-- Generado desde las migraciones originales. Regenerar con npm run prepare:preview-sql.
-- Ejecutar el archivo completo en una consulta del SQL Editor.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';


do $verify$
begin
  if to_regprocedure('public.horizonte_execute(uuid,uuid,jsonb)') is null then
    raise exception 'Falta el bloque anterior. Ejecuta los archivos en el orden indicado.';
  end if;
end;
$verify$;

-- BLOQUE 04 · Respaldos y demostraciones aisladas (20261128000400_horizonte_demo.sql)
create function horizonte.demo_data() returns jsonb
language sql immutable set search_path = '' as $$
  with names as (
    select array['Gómez','Torres','Vega','Rojas','Muñoz','Castillo','Paredes','Flores','Mora','Vargas','León','Ruiz','Ortiz','Silva','Cruz'] surnames,
      array['Sofía','Mateo','Valentina','Lucas','Isabella','Daniel','Camila','Samuel','Martina','Nicolás','Emilia','Tomás','Lucía','Benjamín','Renata'] students,
      array['María','Carlos','Ana','Jorge','Luisa','Pedro','Andrea','Miguel','Elena','David','Cecilia','Pablo'] reps
  ), people as (
    select i, i%50 position, surnames[1+i%15] surname, students[1+i%15] first_name, reps[1+(i+3)%12] rep
    from generate_series(0,299) i cross join names
  )
  select jsonb_build_object('cash',126000,'reserve',41000,'families',jsonb_agg(jsonb_build_object(
    'id',i+1,'name','Familia '||surname||' · '||lpad((i+1)::text,3,'0'),
    'student',first_name||' '||surname,'rep',rep||' '||surname,'phone','09'||(12340000+i)::text,
    'email','familia.'||lower(translate(surname,'áéíóúñ','aeioun'))||(i+1)::text||'@correo.example',
    'address','Calle '||(10+i%18)||' y Av. Escolar '||(1+i%9),
    'channel',(array['WhatsApp','Correo','Llamada'])[1+i%3],
    'course',(1+i/30)||'.º Básica','status',case when position<40 then 'Pagada' when position<46 then 'Pendiente' else 'En mora' end,
    'old',case position when 49 then 360 when 48 then 180 else 0 end,'rec',position>=44,'fee',180,'active',true,
    'case',case when position=49 and i<150 then 'Dificultad comunicada' else '' end,'discount',0,'agreement',0,
    'logs',case when position>=46 then '["17 feb · Llamada de seguimiento con la familia","14 feb · Recordatorio WhatsApp registrado como muestra","10 feb · Correo con detalle de saldo pendiente"]'::jsonb
      when position>=40 then '["16 feb · Recordatorio automático de muestra","12 feb · Mensaje de confirmación de vencimiento próximo"]'::jsonb
      else '["05 feb · Pago registrado sin novedades"]'::jsonb end
  ) order by i),
  'bills','[["Nómina docente",21250,25,false],["Nómina administrativa y servicios",7500,25,false],["Aportes y beneficios",5750,28,false],["Alquiler",2500,5,true],["Agua, luz e internet",800,10,true],["Materiales y mantenimiento",1600,26,false],["Otros gastos",1600,12,true]]'::jsonb,
  'goals','[{"name":"Nuevo laboratorio de ciencias","target":30000,"saved":12000,"date":"2027-08-31"},{"name":"Renovación del patio escolar","target":15000,"saved":6000,"date":"2027-07-31"}]'::jsonb,
  'tasks','[{"name":"Revisar cartera vencida","cat":"Cobranzas","priority":"Alta","owner":"Administración","date":"2027-02-20","done":false,"page":"pensiones"},{"name":"Confirmar cobertura de nómina","cat":"Finanzas","priority":"Alta","owner":"Dirección financiera","date":"2027-02-25","done":false,"page":"presupuesto"},{"name":"Evaluar casos de permanencia","cat":"Retención","priority":"Alta","owner":"Dirección","date":"2027-02-22","done":false,"page":"retencion"},{"name":"Revisar reserva de vacaciones","cat":"Previsión","priority":"Media","owner":"Dirección financiera","date":"2027-02-28","done":false,"page":"prevision"}]'::jsonb
  ) from people;
$$;

create function horizonte.load_v2(p_institution uuid, p_backup jsonb) returns void
language plpgsql volatile set search_path = '' as $$
declare
  term uuid;
  account uuid;
  family uuid;
  student uuid;
  course uuid;
  enrollment uuid;
  obligation uuid;
  agreement uuid;
  movement uuid;
  receipt uuid;
  resource uuid;
  alert uuid;
  row jsonb;
  item text;
  fee numeric;
  previous numeric;
  current_status text;
  audit_date date := '2027-02-18';
  opening numeric := (p_backup->>'cash')::numeric;
  i integer;
  j integer;
begin
  if not coalesce(jsonb_typeof(p_backup->'families')='array'
    and jsonb_array_length(p_backup->'families') between 1 and 2000
    and jsonb_typeof(p_backup->'bills')='array'
    and jsonb_typeof(p_backup->'goals')='array'
    and jsonb_typeof(p_backup->'tasks')='array'
    and opening >= 0, false) then
    raise exception 'Respaldo de demostración inválido' using errcode='22023';
  end if;
  insert into horizonte.terms(institution_id,name,starts_on,ends_on,nominal_fee,operating_cost)
  values(p_institution,'2026–2027','2026-09-01','2027-08-31',180,41000) returning id into term;
  insert into horizonte.courses(institution_id,name,position)
  select p_institution,course_number||'.º Básica',course_number from generate_series(1,10) course_number;
  insert into horizonte.budget_lines(institution_id,term_id,service_month,planned_income,legacy_collections,legacy_expenses)
  select p_institution,term,('2026-09-01'::date+make_interval(months => month_offset))::date,
    case when month_offset=0 then 94500 when month_offset<=9 then 54000 else 0 end,
    (array[94500,52200,50400,48600,46800])[month_offset+1],case when month_offset<5 then 41000 end
  from generate_series(0,11) month_offset;
  insert into horizonte.bank_accounts(institution_id,name,is_default) values(p_institution,'Caja de demostración',true) returning id into account;
  insert into horizonte.funds(institution_id,name,kind,target)
  values(p_institution,'Reserva operativa','reserve',(p_backup->>'reserve')::numeric);
  for row in select value from jsonb_array_elements(p_backup->'families') loop
    current_status := row->>'status';
    if not coalesce(current_status in ('Pagada','Pendiente','En mora'),false) then
      raise exception 'Estado de pensión inválido' using errcode='22023';
    end if;
    select id into strict course from horizonte.courses where institution_id=p_institution and name=row->>'course';
    fee := (row->>'fee')::numeric;
    previous := (row->>'old')::numeric;
    if previous is null or previous<0 then raise exception 'Saldo histórico inválido' using errcode='22023'; end if;
    insert into horizonte.families(institution_id,name,legacy_number) values(p_institution,row->>'name',(row->>'id')::bigint) returning id into family;
    insert into horizonte.representatives(institution_id,family_id,name,phone,email,address,channel,is_primary)
    values(p_institution,family,row->>'rep',row->>'phone',row->>'email',row->>'address',row->>'channel',true);
    insert into horizonte.students(institution_id,family_id,name) values(p_institution,family,row->>'student') returning id into student;
    insert into horizonte.enrollments(institution_id,student_id,term_id,course_id,tuition,recurring_legacy,withdrawn_on)
    values(p_institution,student,term,course,fee,(row->>'rec')::boolean,
      case when not (row->>'active')::boolean then '2027-03-01'::date end) returning id into enrollment;
    insert into horizonte.tuition_obligations(institution_id,enrollment_id,service_month,due_on,amount)
    values(p_institution,enrollment,'2027-02-01',case when current_status='Pendiente' then '2027-02-25'::date else '2027-02-10'::date end,fee)
    returning id into obligation;
    if current_status='Pagada' then
      opening := opening-fee;
      insert into horizonte.bank_movements(institution_id,account_id,occurred_on,amount,kind)
      values(p_institution,account,'2027-02-05',fee,'collection') returning id into movement;
      insert into horizonte.receipts(institution_id,family_id,movement_id) values(p_institution,family,movement) returning id into receipt;
      insert into horizonte.receipt_allocations values(p_institution,receipt,obligation,fee);
    end if;
    -- La deuda v2 carece de fechas. Registrar el arrastre en enero como bloque histórico.
    if previous>0 then
      insert into horizonte.tuition_obligations(institution_id,enrollment_id,service_month,due_on,amount)
      values(p_institution,enrollment,'2027-01-01','2027-01-31',previous);
    end if;
    if nullif(row->>'case','') is not null then
      insert into horizonte.retention_cases(institution_id,enrollment_id,state) values(p_institution,enrollment,row->>'case');
    end if;
    if (row->>'discount')::numeric>0 then
      insert into horizonte.tuition_discounts(institution_id,enrollment_id,starts_on,ends_on,percent)
      values(p_institution,enrollment,'2027-03-01','2027-06-30',(row->>'discount')::numeric);
    end if;
    if (row->>'agreement')::integer>0 and (previous>0 or current_status<>'Pagada') then
      insert into horizonte.agreements(institution_id,family_id,installments,state)
      values(p_institution,family,(row->>'agreement')::integer,'proposed') returning id into agreement;
      insert into horizonte.agreement_obligations
      select p_institution,agreement,o.id from horizonte.obligations_at(p_institution,audit_date) o
      where o.enrollment_id=enrollment and o.balance>0;
    end if;
    j := 0;
    for item in select value from jsonb_array_elements_text(row->'logs') loop
      insert into horizonte.communications(institution_id,family_id,kind,state,effective_on,message,updated_at)
      values(p_institution,family,'legacy','recorded',audit_date,item,now()-make_interval(secs => j));
      j := j+1;
    end loop;
  end loop;
  for row in select value from jsonb_array_elements(p_backup->'bills') loop
    fee := (row->>1)::numeric;
    i := (row->>2)::integer;
    insert into horizonte.expenses(institution_id,name,due_on,amount)
    values(p_institution,row->>0,make_date(2027,2,i),fee) returning id into resource;
    if row->>0 in ('Nómina docente','Nómina administrativa y servicios','Aportes y beneficios') then
      insert into horizonte.payroll values(p_institution,resource,'2027-02-01',row->>0);
    end if;
    if (row->>3)::boolean then
      opening := opening+fee;
      insert into horizonte.bank_movements(institution_id,account_id,occurred_on,amount,kind)
      values(p_institution,account,least(audit_date,make_date(2027,2,i)),-fee,'expense') returning id into movement;
      insert into horizonte.expense_payments values(p_institution,resource,movement);
    end if;
  end loop;
  insert into horizonte.bank_movements(institution_id,account_id,occurred_on,amount,kind)
  values(p_institution,account,'2027-01-31',opening,'opening');
  for row in select value from jsonb_array_elements(p_backup->'goals') loop
    insert into horizonte.goals(institution_id,name,target,due_on)
    values(p_institution,row->>'name',(row->>'target')::numeric,(row->>'date')::date) returning id into resource;
    if (row->>'saved')::numeric>0 then
      insert into horizonte.goal_contributions(institution_id,goal_id,amount,effective_on)
      values(p_institution,resource,(row->>'saved')::numeric,audit_date);
    end if;
  end loop;
  i := 0;
  for row in select value from jsonb_array_elements(p_backup->'tasks') loop
    i := i+1;
    insert into horizonte.alerts(institution_id,kind,source_key,state)
    values(p_institution,'legacy_task',i::text,case when (row->>'done')::boolean then 'resolved' else 'open' end)
    returning id into alert;
    insert into horizonte.tasks(institution_id,alert_id,name,category,priority,owner,due_on,done,page)
    values(p_institution,alert,row->>'name',row->>'cat',row->>'priority',row->>'owner',(row->>'date')::date,
      (row->>'done')::boolean,row->>'page');
  end loop;
end;
$$;

create function horizonte.backup_tables() returns text[]
language sql immutable set search_path = '' as $$
  select array['terms','courses','families','representatives','students','enrollments','tuition_obligations',
    'bank_accounts','bank_movements','receipts','receipt_allocations','agreements','agreement_obligations',
    'expenses','payroll','expense_payments','budget_lines','funds','goals','goal_contributions',
    'communications','reminders','retention_cases','tuition_discounts','alerts','tasks','scenarios'];
$$;

create function public.horizonte_export(p_institution uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare relation text; rows jsonb; snapshot jsonb := '{}';
begin
  perform horizonte.require_member(p_institution);
  foreach relation in array horizonte.backup_tables() loop
    execute format('select coalesce(jsonb_agg(to_jsonb(t)-''institution_id''-''created_by''),''[]'') from horizonte.%I t where t.institution_id=$1',relation)
    into rows using p_institution;
    snapshot := snapshot || jsonb_build_object(relation,rows);
  end loop;
  return jsonb_build_object('format','horizonte-relational-v1','data',snapshot);
end;
$$;

create function public.horizonte_new_demo(p_source uuid, p_request uuid, p_name text, p_backup jsonb default null) returns uuid
language plpgsql volatile security definer set search_path = '' as $$
declare
  created uuid;
  actor uuid := auth.uid();
  fingerprint text;
  relation text;
  rows jsonb;
  prior horizonte.demo_imports;
begin
  perform horizonte.require_member(p_source);
  if p_request is null or nullif(trim(p_name),'') is null or length(p_name)>150 or pg_column_size(p_backup)>5000000 then
    raise exception 'Respaldo o nombre inválido' using errcode='22023';
  end if;
  fingerprint := md5(jsonb_build_array(p_source,p_name,p_backup)::text);
  perform pg_advisory_xact_lock(hashtext(actor::text), hashtext(p_request::text));
  select * into prior from horizonte.demo_imports where user_id=actor and request_id=p_request;
  if found then
    if prior.request_hash <> fingerprint then raise exception 'El identificador corresponde a otra restauración' using errcode='23505'; end if;
    return prior.institution_id;
  end if;
  insert into horizonte.institutions(name,as_of) values(trim(p_name),'2027-02-18') returning id into created;
  if p_backup->>'format'='horizonte-relational-v1' then
    foreach relation in array horizonte.backup_tables() loop
      if not coalesce(jsonb_typeof(p_backup->'data'->relation)='array',false) then
        raise exception 'Respaldo relacional incompleto' using errcode='22023';
      end if;
      select coalesce(jsonb_agg((element - 'created_by') || jsonb_build_object('institution_id',created)), '[]')
      into rows from jsonb_array_elements(p_backup->'data'->relation) element;
      execute format('insert into horizonte.%I select * from jsonb_populate_recordset(null::horizonte.%I,$1)',relation,relation)
      using rows;
    end loop;
  else
    perform horizonte.load_v2(created,coalesce(p_backup,horizonte.demo_data()));
  end if;
  perform horizonte.check_ledger(created);
  if (select count(*) from horizonte.terms where institution_id=created and '2027-02-18'::date between starts_on and ends_on)<>1
    or not exists (select 1 from horizonte.bank_accounts where institution_id=created and is_default)
    or not exists (select 1 from horizonte.funds where institution_id=created) then
    raise exception 'La demostración requiere período, cuenta y reserva' using errcode='22023';
  end if;
  insert into horizonte.memberships(institution_id,user_id) values(created,actor);
  insert into horizonte.demo_imports values(actor,p_request,created,fingerprint);
  return created;
end;
$$;

revoke execute on all functions in schema horizonte from public, anon, authenticated;
grant execute on function horizonte.is_member(uuid) to authenticated;
revoke execute on function public.horizonte_export(uuid), public.horizonte_new_demo(uuid,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.horizonte_export(uuid), public.horizonte_new_demo(uuid,uuid,text,jsonb) to authenticated;
do $verify$
declare signature text;
begin
  if to_regprocedure('horizonte.load_v2(uuid,jsonb)') is null then
    raise exception 'Bloque 04: falta la carga de demostración';
  end if;
  foreach signature in array array['public.horizonte_export(uuid)', 'public.horizonte_new_demo(uuid,uuid,text,jsonb)'] loop
    if has_function_privilege('anon', signature, 'EXECUTE')
       or not has_function_privilege('authenticated', signature, 'EXECUTE') then
      raise exception 'Bloque 04: privilegios inesperados para %', signature;
    end if;
  end loop;
end;
$verify$;

commit;

-- Consulta de verificación


select signature, to_regprocedure(signature) is not null as exists_in_db,
       has_function_privilege('anon', to_regprocedure(signature), 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', to_regprocedure(signature), 'EXECUTE') as authenticated_execute
from unnest(array['public.horizonte_export(uuid)', 'public.horizonte_new_demo(uuid,uuid,text,jsonb)']) as rpc(signature);
