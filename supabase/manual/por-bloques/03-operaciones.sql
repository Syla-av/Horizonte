-- Generado desde las migraciones originales. Regenerar con npm run prepare:preview-sql.
-- Ejecutar el archivo completo en una consulta del SQL Editor.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';


do $verify$
begin
  if to_regprocedure('public.horizonte_snapshot(uuid)') is null then
    raise exception 'Falta el bloque anterior. Ejecuta los archivos en el orden indicado.';
  end if;
end;
$verify$;

-- BLOQUE 03 · Operaciones transaccionales y conciliación (20261128000300_horizonte_commands.sql)
create function horizonte.add_task(p_institution uuid, p_name text, p_category text, p_page text, p_date date)
returns uuid language sql volatile set search_path = '' as $$
  insert into horizonte.tasks(institution_id,name,category,priority,owner,due_on,page)
  values (p_institution,p_name,p_category,'Media','Administración',p_date,p_page)
  returning id;
$$;

create function horizonte.check_ledger(p_institution uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if exists (
    select 1 from horizonte.receipts r
    join horizonte.bank_movements m on (m.institution_id,m.id)=(r.institution_id,r.movement_id)
    where r.institution_id=p_institution and (m.kind <> 'collection' or m.amount <>
      coalesce((select sum(a.amount) from horizonte.receipt_allocations a where a.institution_id=r.institution_id and a.receipt_id=r.id),0))
  ) or exists (
    select 1 from horizonte.receipt_allocations a
    join horizonte.receipts r on (r.institution_id,r.id)=(a.institution_id,a.receipt_id)
    join horizonte.tuition_obligations o on (o.institution_id,o.id)=(a.institution_id,a.obligation_id)
    join horizonte.enrollments e on (e.institution_id,e.id)=(o.institution_id,o.enrollment_id)
    join horizonte.students s on (s.institution_id,s.id)=(e.institution_id,e.student_id)
    where a.institution_id=p_institution and s.family_id <> r.family_id
  ) or exists (
    select 1 from horizonte.tuition_obligations o join horizonte.receipt_allocations a
      on (a.institution_id,a.obligation_id)=(o.institution_id,o.id)
    where o.institution_id=p_institution group by o.id,o.amount having sum(a.amount)>o.amount
  ) or exists (
    select 1 from horizonte.expense_payments p
    join horizonte.expenses e on (e.institution_id,e.id)=(p.institution_id,p.expense_id)
    join horizonte.bank_movements m on (m.institution_id,m.id)=(p.institution_id,p.movement_id)
    where p.institution_id=p_institution and (m.kind <> 'expense' or m.amount <> -e.amount)
  ) or exists (
    select 1 from horizonte.bank_movements m where m.institution_id=p_institution and (
      (m.kind='collection' and not exists (select 1 from horizonte.receipts r where (r.institution_id,r.movement_id)=(m.institution_id,m.id)))
      or (m.kind='expense' and not exists (select 1 from horizonte.expense_payments p where (p.institution_id,p.movement_id)=(m.institution_id,m.id))))
  ) or exists (
    select 1 from horizonte.agreement_obligations ao
    join horizonte.agreements a on (a.institution_id,a.id)=(ao.institution_id,ao.agreement_id)
    join horizonte.tuition_obligations o on (o.institution_id,o.id)=(ao.institution_id,ao.obligation_id)
    join horizonte.enrollments e on (e.institution_id,e.id)=(o.institution_id,o.enrollment_id)
    join horizonte.students s on (s.institution_id,s.id)=(e.institution_id,e.student_id)
    where ao.institution_id=p_institution and s.family_id <> a.family_id
  ) or exists (
    select 1 from horizonte.goals g join horizonte.goal_contributions c on (c.institution_id,c.goal_id)=(g.institution_id,g.id)
    where g.institution_id=p_institution group by g.id,g.target having sum(c.amount)>g.target
  ) then
    raise exception 'Los movimientos, obligaciones y aportes no concilian' using errcode = '23514';
  end if;
end;
$$;

create function public.horizonte_execute(p_institution uuid, p_request uuid, p_command jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  verb text := p_command->>'type';
  target_id uuid := nullif(p_command->>'target','')::uuid;
  fingerprint text := md5(p_command::text);
  actor uuid := auth.uid();
  inst horizonte.institutions;
  term horizonte.terms;
  prior horizonte.activity_events;
  family horizonte.families;
  enrollment horizonte.enrollments;
  expense horizonte.expenses;
  goal horizonte.goals;
  task horizonte.tasks;
  command_date date;
  month date;
  account uuid;
  movement uuid;
  related uuid;
  obligations uuid[];
  total numeric;
  amount numeric(14,2);
  saved numeric;
  summary jsonb;
  scenario jsonb;
  entry_name text := nullif(trim(p_command->>'name'),'');
  channel text;
  count_installments integer;
  note text;
  message text;
  result jsonb;
begin
  if p_request is null then raise exception 'Se requiere identificador de operación' using errcode='22023'; end if;
  perform horizonte.require_member(p_institution);
  select * into strict inst from horizonte.institutions where id=p_institution for update;
  perform horizonte.require_member(p_institution);
  select * into prior from horizonte.activity_events where institution_id=p_institution and request_id=p_request;
  if found then
    if prior.request_hash <> fingerprint or prior.actor_id is distinct from actor then
      raise exception 'El identificador corresponde a otra operación' using errcode='23505';
    end if;
    return prior.result;
  end if;
  month := date_trunc('month',inst.as_of)::date;
  select * into strict term from horizonte.terms where institution_id=p_institution and inst.as_of between starts_on and ends_on;
  command_date := coalesce((p_command->>'date')::date,inst.as_of);

  if verb in ('collect','remind','agreement','openCase','discount','withdraw') then
    select * into enrollment from horizonte.enrollments where institution_id=p_institution and id=target_id and term_id=term.id;
    if enrollment.id is null then raise exception 'Estudiante no encontrado' using errcode='P0002'; end if;
    select f.* into strict family from horizonte.families f join horizonte.students s
      on (s.institution_id,s.family_id)=(f.institution_id,f.id)
      where (s.institution_id,s.id)=(p_institution,enrollment.student_id);
    related := family.id;
  end if;

  case verb
    when 'collect' then
      if coalesce(p_command->>'scope','family') not in ('family','student') then
        raise exception 'Alcance de cobro inválido' using errcode='22023';
      end if;
      if command_date > inst.as_of or command_date < term.starts_on then
        raise exception 'Fecha de cobro fuera del período disponible' using errcode='22023';
      end if;
      select array_agg(o.id),sum(o.balance) into obligations,total
      from horizonte.obligations_at(p_institution,inst.as_of) o
      where o.family_id=family.id and o.service_month<=month and o.balance>0
        and (coalesce(p_command->>'scope','family')='family' or o.enrollment_id=enrollment.id);
      if total is null then raise exception 'No hay saldo pendiente' using errcode='22023'; end if;
      select id into strict account from horizonte.bank_accounts where institution_id=p_institution and is_default;
      insert into horizonte.bank_movements(institution_id,account_id,occurred_on,amount,kind)
      values(p_institution,account,command_date,total,'collection') returning id into movement;
      insert into horizonte.receipts(institution_id,family_id,movement_id,created_by)
      values(p_institution,family.id,movement,actor) returning id into related;
      insert into horizonte.receipt_allocations(institution_id,receipt_id,obligation_id,amount)
      select p_institution,related,o.id,o.balance from horizonte.obligations_at(p_institution,inst.as_of) o where o.id=any(obligations);
      update horizonte.agreements a set state='paid',updated_at=now()
      where a.institution_id=p_institution and a.family_id=family.id and a.state='proposed'
        and not exists (
          select 1 from horizonte.agreement_obligations ao
          join horizonte.obligations_at(p_institution,inst.as_of) o on o.id=ao.obligation_id
          where ao.institution_id=a.institution_id and ao.agreement_id=a.id and o.balance>0
        );
      note := 'Pago registrado · USD ' || total;
      message := 'Pago registrado';
    when 'remind' then
      select r.channel into channel from horizonte.representatives r
      where r.institution_id=p_institution and r.family_id=family.id order by r.is_primary desc,r.id limit 1;
      insert into horizonte.communications(institution_id,family_id,kind,state,channel,effective_on,message)
      values(p_institution,family.id,'reminder','simulated',channel,inst.as_of,
        'Recordatorio ' || coalesce(channel,'') || ' simulado (sin envío real)') returning id into related;
      insert into horizonte.reminders(institution_id,communication_id,scheduled_on) values(p_institution,related,inst.as_of);
      perform horizonte.add_task(p_institution,'Verificar respuesta · ' || family.name,'Cobranzas','pensiones',inst.as_of+7);
      message := 'Recordatorio simulado y tarea creada';
    when 'agreement' then
      count_installments := (p_command->>'installments')::integer;
      if count_installments is null or count_installments not between 1 and 12 then
        raise exception 'Ingresa entre 1 y 12 cuotas' using errcode='22023';
      end if;
      select array_agg(o.id) into obligations from horizonte.obligations_at(p_institution,inst.as_of) o
      where o.family_id=family.id and o.service_month<=month and o.balance>0;
      if obligations is null then raise exception 'No hay saldo pendiente' using errcode='22023'; end if;
      update horizonte.agreements set state='superseded',updated_at=now()
        where institution_id=p_institution and family_id=family.id and state='proposed';
      insert into horizonte.agreements(institution_id,family_id,installments,state)
      values(p_institution,family.id,count_installments,'proposed') returning id into related;
      insert into horizonte.agreement_obligations select p_institution,related,unnest(obligations);
      perform horizonte.add_task(p_institution,'Confirmar acuerdo · ' || family.name,'Cobranzas','pensiones',inst.as_of+7);
      note := 'Acuerdo propuesto en ' || count_installments || ' cuotas';
      message := 'Propuesta registrada; no se ha recibido dinero';
    when 'openCase' then
      insert into horizonte.retention_cases(institution_id,enrollment_id,state)
      values(p_institution,enrollment.id,'Revisión solicitada') on conflict do nothing;
      if found then
        perform horizonte.add_task(p_institution,'Revisar permanencia · ' || family.name,'Retención','retencion',inst.as_of+7);
      end if;
      related := enrollment.id;
    when 'discount' then
      amount := (p_command->>'percent')::numeric;
      if enrollment.withdrawn_on is not null or amount is null or amount not between 0 and 100 then
        raise exception 'No se puede aplicar esta facilidad' using errcode='22023';
      end if;
      insert into horizonte.retention_cases(institution_id,enrollment_id,state)
      values(p_institution,enrollment.id,'Facilidad aprobada') on conflict(institution_id,enrollment_id)
      do update set state=excluded.state,updated_at=now();
      insert into horizonte.tuition_discounts(institution_id,enrollment_id,starts_on,ends_on,percent)
      values(p_institution,enrollment.id,(month+interval '1 month')::date,least(term.ends_on,(month+interval '5 months - 1 day')::date),amount)
      on conflict(institution_id,enrollment_id) do update set starts_on=excluded.starts_on,
        ends_on=excluded.ends_on,percent=excluded.percent,updated_at=now();
      perform horizonte.add_task(p_institution,'Revisar facilidad · ' || family.name,'Retención','retencion',inst.as_of+7);
      related := enrollment.id;
      note := 'Descuento futuro ' || amount || '%';
      message := 'Facilidad aplicada a previsiones futuras';
    when 'withdraw' then
      update horizonte.enrollments set withdrawn_on=(month+interval '1 month')::date,updated_at=now()
        where institution_id=p_institution and id=enrollment.id and withdrawn_on is null;
      insert into horizonte.retention_cases(institution_id,enrollment_id,state)
      values(p_institution,enrollment.id,'Retiro confirmado') on conflict(institution_id,enrollment_id)
      do update set state=excluded.state,updated_at=now();
      related := enrollment.id;
      message := 'Retiro registrado y previsión actualizada';
    when 'payBill' then
      select * into expense from horizonte.expenses where institution_id=p_institution and id=target_id;
      if expense.id is null then raise exception 'Obligación no encontrada' using errcode='P0002'; end if;
      if exists (select 1 from horizonte.expense_payments where institution_id=p_institution and expense_id=target_id) then
        raise exception 'La obligación ya está pagada' using errcode='23505';
      end if;
      if command_date > inst.as_of or command_date < term.starts_on then
        raise exception 'Fecha de pago fuera del período disponible' using errcode='22023';
      end if;
      if (horizonte.totals(p_institution)->>'cash')::numeric < expense.amount then
        raise exception 'Saldo insuficiente' using errcode='22023';
      end if;
      select id into strict account from horizonte.bank_accounts where institution_id=p_institution and is_default;
      insert into horizonte.bank_movements(institution_id,account_id,occurred_on,amount,kind)
      values(p_institution,account,command_date,-expense.amount,'expense') returning id into movement;
      insert into horizonte.expense_payments values(p_institution,expense.id,movement);
      related := expense.id;
      message := 'Pago registrado en la demostración';
    when 'createGoal' then
      insert into horizonte.goals(institution_id,name,target,due_on)
      values(p_institution,entry_name,(p_command->>'amount')::numeric,(p_command->>'date')::date) returning id into related;
      message := 'Meta creada';
    when 'editGoal', 'contribute' then
      select * into goal from horizonte.goals where institution_id=p_institution and id=target_id;
      if goal.id is null then raise exception 'Meta no encontrada' using errcode='P0002'; end if;
      select coalesce(sum(c.amount),0) into saved from horizonte.goal_contributions c
      where c.institution_id=p_institution and c.goal_id=target_id;
      amount := (p_command->>'amount')::numeric;
      if amount is null or amount<=0 then raise exception 'Importe inválido' using errcode='22023'; end if;
      if verb='editGoal' then
        if amount<saved then raise exception 'El objetivo debe cubrir el aporte acumulado' using errcode='22023'; end if;
        update horizonte.goals set target=amount,updated_at=now() where institution_id=p_institution and id=target_id;
        message := 'Meta actualizada';
      else
        summary := horizonte.totals(p_institution);
        if amount > least(goal.target-saved,horizonte.prudent(summary,horizonte.project(p_institution,horizonte.base_parameters()))) then
          raise exception 'Aporte fuera del límite prudente disponible' using errcode='22023';
        end if;
        insert into horizonte.goal_contributions(institution_id,goal_id,amount,effective_on)
        values(p_institution,target_id,amount,inst.as_of);
        message := 'Recursos asignados';
      end if;
      related := target_id;
    when 'createTask' then
      related := horizonte.add_task(p_institution,entry_name,p_command->>'category',p_command->>'page',inst.as_of+7);
      message := 'Tarea creada';
    when 'assignTask', 'toggleTask' then
      select * into task from horizonte.tasks where institution_id=p_institution and id=target_id;
      if task.id is null then raise exception 'Tarea no encontrada' using errcode='P0002'; end if;
      if verb='assignTask' then
        update horizonte.tasks set owner=nullif(trim(p_command->>'owner'),''),updated_at=now()
        where institution_id=p_institution and id=target_id;
        message := 'Responsable actualizado';
      else
        update horizonte.tasks set done=(p_command->>'done')::boolean,updated_at=now()
        where institution_id=p_institution and id=target_id;
        if task.alert_id is not null then
          update horizonte.alerts a set state=case when exists (
            select 1 from horizonte.tasks t where (t.institution_id,t.alert_id)=(a.institution_id,a.id) and not t.done
          ) then 'open' else 'resolved' end,updated_at=now()
          where (a.institution_id,a.id)=(p_institution,task.alert_id);
        end if;
      end if;
      related := target_id;
    when 'setReserve' then
      update horizonte.funds set target=(p_command->>'amount')::numeric,updated_at=now()
      where institution_id=p_institution and kind='reserve' returning id into related;
      message := 'Reserva actualizada';
    when 'saveScenario' then
      scenario := p_command->'inputs';
      perform horizonte.project(p_institution,scenario);
      insert into horizonte.scenarios(institution_id,term_id,name,rate,withdrawals,recovery,extra,savings,created_by)
      values (p_institution,term.id,entry_name,(scenario->>'rate')::numeric,(scenario->>'withdraw')::integer,
        (scenario->>'recover')::numeric,(scenario->>'extra')::numeric,(scenario->>'cut')::numeric,actor)
      on conflict(institution_id,term_id,name) do update set rate=excluded.rate,withdrawals=excluded.withdrawals,
        recovery=excluded.recovery,extra=excluded.extra,savings=excluded.savings,updated_at=now()
      returning id into related;
      message := 'Escenario guardado';
    else raise exception 'Operación desconocida' using errcode='22023';
  end case;

  if note is not null then
    insert into horizonte.communications(institution_id,family_id,kind,state,effective_on,message)
    values(p_institution,family.id,case verb when 'collect' then 'collection' when 'agreement' then 'agreement' else 'retention' end,
      'recorded',case when verb='collect' then command_date else inst.as_of end,note);
  end if;
  if verb in ('collect','payBill','contribute') then
    perform horizonte.check_ledger(p_institution);
  end if;
  result := jsonb_build_object('message',message,'entityId',related,'amount',total);
  insert into horizonte.activity_events(institution_id,request_id,actor_id,kind,request_hash,result)
  values(p_institution,p_request,actor,verb,fingerprint,result);
  return result;
end;
$$;

revoke execute on all functions in schema horizonte from public, anon, authenticated;
revoke execute on function public.horizonte_execute(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.horizonte_execute(uuid,uuid,jsonb) to authenticated;
do $verify$
begin
  if to_regprocedure('horizonte.check_ledger(uuid)') is null
     or has_function_privilege('anon', 'public.horizonte_execute(uuid,uuid,jsonb)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.horizonte_execute(uuid,uuid,jsonb)', 'EXECUTE') then
    raise exception 'Bloque 03: faltan funciones o los permisos son incorrectos';
  end if;
end;
$verify$;

commit;

-- Consulta de verificación


select signature, to_regprocedure(signature) is not null as exists_in_db,
       has_function_privilege('anon', to_regprocedure(signature), 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', to_regprocedure(signature), 'EXECUTE') as authenticated_execute
from unnest(array['public.horizonte_execute(uuid,uuid,jsonb)']) as rpc(signature);
