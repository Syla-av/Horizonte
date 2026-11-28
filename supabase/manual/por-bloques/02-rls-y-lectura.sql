-- Generado desde las migraciones originales. Regenerar con npm run prepare:preview-sql.
-- Ejecutar el archivo completo en una consulta del SQL Editor.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';


do $verify$
begin
  if (select count(*) from pg_tables where schemaname='horizonte' and rowsecurity) <> 32 then
    raise exception 'Falta el bloque 01 o su protección RLS. Verifica el archivo anterior.';
  end if;
end;
$verify$;

-- BLOQUE 02 · RLS y funciones de lectura (20261128000200_horizonte_read.sql)
create function horizonte.is_member(p_institution uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from horizonte.memberships
    where institution_id = p_institution and user_id = auth.uid() and active
  );
$$;
revoke all on function horizonte.is_member(uuid) from public, anon, authenticated;

do $$
declare relation text;
begin
  for relation in select tablename from pg_catalog.pg_tables where schemaname = 'horizonte' loop
    execute format('alter table horizonte.%I enable row level security', relation);
    execute format('revoke all on horizonte.%I from public, anon, authenticated', relation);
    if relation not in ('institutions','profiles','memberships','demo_imports') then
      execute format(
        'create policy institution_read on horizonte.%I for select to authenticated using (horizonte.is_member(institution_id))', relation
      );
    end if;
  end loop;
end;
$$;
create policy institution_read on horizonte.institutions for select to authenticated using (horizonte.is_member(id));
create policy profile_read on horizonte.profiles for select to authenticated using (id = (select auth.uid()));
create policy membership_read on horizonte.memberships for select to authenticated using (active and user_id = (select auth.uid()));
create policy demo_read on horizonte.demo_imports for select to authenticated using (user_id = (select auth.uid()));

create function horizonte.require_member(p_institution uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not horizonte.is_member(p_institution) then
    raise exception 'Institución no autorizada' using errcode = '42501';
  end if;
end;
$$;

create function horizonte.obligations_at(p_institution uuid, p_date date)
returns table (id uuid, enrollment_id uuid, family_id uuid, service_month date, due_on date, amount numeric, paid numeric, balance numeric)
language sql stable set search_path = '' as $$
  select o.id, o.enrollment_id, s.family_id, o.service_month, o.due_on, o.amount, a.paid, o.amount - a.paid
  from horizonte.tuition_obligations o
  join horizonte.enrollments e on (e.institution_id,e.id) = (o.institution_id,o.enrollment_id)
  join horizonte.students s on (s.institution_id,s.id) = (e.institution_id,e.student_id)
  cross join lateral (
    select coalesce(sum(a.amount),0) as paid
    from horizonte.receipt_allocations a
    join horizonte.receipts r on (r.institution_id,r.id) = (a.institution_id,a.receipt_id)
    join horizonte.bank_movements m on (m.institution_id,m.id) = (r.institution_id,r.movement_id)
    where a.institution_id = o.institution_id and a.obligation_id = o.id and m.occurred_on <= p_date
  ) a
  where o.institution_id = p_institution;
$$;

create function horizonte.totals(p_institution uuid) returns jsonb
language sql stable set search_path = '' as $$
  with ctx as (
    select as_of, date_trunc('month',as_of)::date as service_month
    from horizonte.institutions where id = p_institution
  ), ledger as (
    select coalesce(sum(m.amount),0) as cash from ctx
    join horizonte.bank_movements m on m.institution_id = p_institution and m.occurred_on <= ctx.as_of
  ), tuition as (
    select coalesce(sum(o.paid) filter (where o.service_month = ctx.service_month),0) as paid,
      coalesce(sum(o.balance) filter (where o.due_on >= ctx.as_of),0) as pending,
      coalesce(sum(o.balance) filter (where o.due_on < ctx.as_of),0) as late
    from ctx cross join lateral horizonte.obligations_at(p_institution,ctx.as_of) o
    where o.service_month <= ctx.service_month
  ), obligations as (
    select coalesce(sum(e.amount),0) as bills
    from ctx join horizonte.expenses e on e.institution_id = p_institution
    where e.due_on < (ctx.service_month + interval '1 month')::date
      and not exists (
        select 1 from horizonte.expense_payments p
        join horizonte.bank_movements m on (m.institution_id,m.id) = (p.institution_id,p.movement_id)
        where p.institution_id = e.institution_id and p.expense_id = e.id and m.occurred_on <= ctx.as_of
      )
  ), assigned as (
    select coalesce(sum(c.amount),0) as goals from ctx
    join horizonte.goal_contributions c on c.institution_id = p_institution and c.effective_on <= ctx.as_of
  ), reserved as (
    select coalesce(sum(f.target),0) as reserve from horizonte.funds f where f.institution_id = p_institution
  ), students as (
    select count(*) filter (where e.withdrawn_on is null) as active
    from ctx join horizonte.terms t on t.institution_id = p_institution and ctx.as_of between t.starts_on and t.ends_on
    join horizonte.enrollments e on (e.institution_id,e.term_id) = (t.institution_id,t.id)
  )
  select jsonb_build_object(
    'cash', cash, 'reserve', reserve, 'paid', paid, 'pending', pending, 'late', late,
    'portfolio', pending + late, 'bills', bills, 'goals', goals, 'active', active,
    'protectedFunds', reserve + goals, 'free', cash - bills - reserve - goals
  ) from ledger, tuition, obligations, assigned, reserved, students;
$$;

create function horizonte.project(p_institution uuid, p_scenario jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  totals jsonb := horizonte.totals(p_institution);
  cutoff date;
  first_month date;
  target_month date;
  term horizonte.terms;
  rate numeric := (p_scenario->>'rate')::numeric;
  withdrawals integer := (p_scenario->>'withdraw')::integer;
  recovery numeric := (p_scenario->>'recover')::numeric;
  extra numeric := (p_scenario->>'extra')::numeric;
  savings numeric := (p_scenario->>'cut')::numeric;
  protected numeric := (totals->>'protectedFunds')::numeric;
  cash numeric := (totals->>'cash')::numeric - (totals->>'bills')::numeric;
  portfolio numeric := (totals->>'portfolio')::numeric;
  recovered numeric;
  gross numeric;
  active integer;
  balances numeric[] := '{}';
  lowest numeric;
  below integer := 0;
begin
  if not coalesce(rate between 0 and 100 and withdrawals between 0 and 80 and recovery between 0 and 100
    and extra between 0 and 60000 and savings between 0 and 10000, false) then
    raise exception 'Escenario inválido' using errcode = '22023';
  end if;
  select as_of into strict cutoff from horizonte.institutions where id = p_institution;
  select * into strict term from horizonte.terms where institution_id = p_institution and cutoff between starts_on and ends_on;
  first_month := (date_trunc('month',cutoff) + interval '1 month')::date;
  recovered := round(portfolio * recovery / 100,2);
  for i in 0..5 loop
    target_month := (first_month + make_interval(months => i))::date;
    gross := 0;
    active := 0;
    if exists (select 1 from horizonte.budget_lines b
      where (b.institution_id,b.term_id,b.service_month) = (p_institution,term.id,target_month) and b.planned_income > 0) then
      select coalesce(sum(e.tuition * (1 - coalesce(d.percent,0) / 100)),0), count(*)
      into gross, active from horizonte.enrollments e
      left join horizonte.tuition_discounts d on (d.institution_id,d.enrollment_id) = (e.institution_id,e.id)
        and target_month between d.starts_on and d.ends_on
      where e.institution_id = p_institution and e.term_id = term.id
        and (e.withdrawn_on is null or e.withdrawn_on > target_month);
    end if;
    cash := cash - term.operating_cost
      + case when active > 0 then round(gross * (active - least(active,withdrawals)) / active * rate / 100,2) else 0 end
      + case when i = 0 then recovered - extra + savings else 0 end;
    balances := array_append(balances,cash);
    lowest := least(lowest,cash);
    if cash < protected then below := below + 1; end if;
  end loop;
  return jsonb_build_object('balances',balances,'minimum',lowest,'end',cash,'gap',greatest(0,protected-lowest),
    'monthsBelow',below,'additionalRecoverable',portfolio-recovered);
end;
$$;

create function horizonte.base_parameters() returns jsonb
language sql immutable set search_path = '' as $$
  select '{"rate":85,"withdraw":0,"recover":40,"extra":0,"cut":0}'::jsonb;
$$;

create function horizonte.prudent(p_totals jsonb, p_projection jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select greatest(0,least((p_totals->>'free')::numeric,(p_projection->>'minimum')::numeric - (p_totals->>'protectedFunds')::numeric));
$$;

create function horizonte.budget(p_institution uuid, p_as_of date, p_term horizonte.terms) returns jsonb
language sql stable set search_path = '' as $$
  with source as (
    select b.service_month as month, b.planned_income as expected, b.legacy_expenses,
      coalesce(b.legacy_collections,0) + coalesce(sum(o.paid),0) as actual
    from horizonte.budget_lines b
    left join horizonte.obligations_at(p_institution,p_as_of) o on o.service_month = b.service_month
    where b.institution_id = p_institution and b.term_id = (p_term).id
    group by b.service_month,b.planned_income,b.legacy_collections,b.legacy_expenses
  ), totals as (
    select coalesce(jsonb_agg(actual order by month) filter (where month <= p_as_of),'[]') as actual,
      coalesce(jsonb_agg(expected order by month) filter (where month <= p_as_of),'[]') as plan,
      coalesce(sum(actual) filter (where month <= p_as_of),0) as collected,
      coalesce(sum(expected) filter (where month <= p_as_of),0) as planned,
      coalesce(sum(expected),0) as annual, coalesce(sum(legacy_expenses) filter (where month <= p_as_of),0) as previous_paid
    from source
  ), bank as (
    select coalesce(sum(amount),0) as balance, coalesce(-sum(amount) filter (where kind = 'expense'),0) as paid
    from horizonte.bank_movements where institution_id = p_institution and occurred_on <= p_as_of
  )
  select jsonb_build_object('actual',actual,'plan',plan,'collected',collected,'planned',planned,'annual',annual,
    'variance',collected-planned,'fulfillment',coalesce(collected * 100 / nullif(planned,0),0),
    'paidExpenses',previous_paid+paid,'cashCoverage',balance/(p_term).operating_cost,
    'breakEven',ceil((p_term).operating_cost/(p_term).nominal_fee))
  from totals,bank;
$$;

create function horizonte.snapshot(p_institution uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  inst horizonte.institutions;
  term horizonte.terms;
  month date;
  totals jsonb;
  base jsonb;
  students jsonb;
begin
  select * into strict inst from horizonte.institutions where id = p_institution;
  select * into strict term from horizonte.terms where institution_id = p_institution and inst.as_of between starts_on and ends_on;
  month := date_trunc('month',inst.as_of)::date;
  totals := horizonte.totals(p_institution);
  base := horizonte.project(p_institution,horizonte.base_parameters());

  with obligations as materialized (select * from horizonte.obligations_at(p_institution, inst.as_of))
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',e.id,'familyId',f.id,'name',f.name,'student',s.name,'course',co.name,'fee',coalesce(debt.current_fee,e.tuition),
    'currentBalance',coalesce(debt.current_balance,0),'old',coalesce(debt.earlier,0),
    'status',case when debt.current_late then 'En mora' when debt.current_balance > 0 then 'Pendiente' else 'Pagada' end,
    'rec',e.recurring_legacy,'active',e.withdrawn_on is null,
    'case',coalesce(rc.state,''),'discount',coalesce(d.percent,0),'agreement',coalesce(a.installments,0),
    'familyOutstanding',coalesce((select sum(o.balance) from obligations o
      where o.family_id=f.id and o.service_month<=month),0),
    'agreementBalance',coalesce((select sum(o.balance) from obligations o
      join horizonte.agreement_obligations ao on ao.institution_id=p_institution and ao.obligation_id=o.id
      where ao.agreement_id=a.id),0),
    'rep',coalesce(r.name,''),'phone',coalesce(r.phone,''),'email',coalesce(r.email,''),
    'address',coalesce(r.address,''),'channel',coalesce(r.channel,'Correo'),
    'representatives',coalesce((select jsonb_agg(jsonb_build_object('name',r2.name,'phone',r2.phone,'email',r2.email,'address',r2.address,'channel',r2.channel)
      order by r2.is_primary desc,r2.name,r2.id) from horizonte.representatives r2 where r2.institution_id = f.institution_id and r2.family_id=f.id),'[]'),
    'logs',coalesce((select jsonb_agg(c.message order by c.effective_on desc,c.updated_at desc,c.id) from horizonte.communications c
      where c.institution_id = f.institution_id and c.family_id = f.id),'[]'),
    'history',coalesce(debt.history,'[]')
  ) order by f.legacy_number nulls last,f.name,s.name,e.id),'[]') into students
  from horizonte.enrollments e
  join horizonte.students s on (s.institution_id,s.id) = (e.institution_id,e.student_id)
  join horizonte.families f on (f.institution_id,f.id) = (s.institution_id,s.family_id)
  join horizonte.courses co on (co.institution_id,co.id) = (e.institution_id,e.course_id)
  left join lateral (select * from horizonte.representatives r where r.institution_id = f.institution_id and r.family_id = f.id
    order by r.is_primary desc,r.id limit 1) r on true
  left join horizonte.retention_cases rc on (rc.institution_id,rc.enrollment_id) = (e.institution_id,e.id)
  left join horizonte.tuition_discounts d on (d.institution_id,d.enrollment_id) = (e.institution_id,e.id) and d.ends_on >= inst.as_of
  left join horizonte.agreements a on a.institution_id = f.institution_id and a.family_id = f.id and a.state = 'proposed'
  left join lateral (
    select sum(amount) filter (where service_month = month) as current_fee,
      sum(balance) filter (where service_month = month) as current_balance,
      bool_or(balance > 0 and due_on < inst.as_of) filter (where service_month = month) as current_late,
      sum(balance) filter (where service_month < month) as earlier,
      jsonb_agg(jsonb_build_object('month',service_month,'dueOn',due_on,'balance',balance,
        'status',case when balance = 0 then 'Pagada' when due_on < inst.as_of then 'En mora' else 'Pendiente' end) order by service_month) as history
    from obligations where enrollment_id = e.id and service_month <= month
  ) debt on true
  where e.institution_id = p_institution and e.term_id = term.id;
  return jsonb_build_object('institution',inst.name,'asOf',inst.as_of,
    'cash',totals->'cash','reserve',totals->'reserve','families',students,
    'courses',coalesce((select jsonb_agg(c.name order by c.position,c.name) from horizonte.courses c where c.institution_id=p_institution),'[]'),
    'financial',jsonb_build_object('totals',totals,'base',base,'prudent',horizonte.prudent(totals,base),'budget',horizonte.budget(p_institution,inst.as_of,term)),
    'expenses',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'amount',x.amount,'dueOn',x.due_on,
      'paid',coalesce(m.occurred_on <= inst.as_of,false)) order by x.due_on,x.name,x.id)
      from horizonte.expenses x left join horizonte.expense_payments p on (x.institution_id,x.id)=(p.institution_id,p.expense_id)
      left join horizonte.bank_movements m on (m.institution_id,m.id)=(p.institution_id,p.movement_id) where x.institution_id=p_institution
      and x.due_on < (month + interval '1 month')::date),'[]'),
    'goals',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'target',g.target,'date',g.due_on,'saved',
      coalesce((select sum(c.amount) from horizonte.goal_contributions c where (c.institution_id,c.goal_id)=(g.institution_id,g.id)
      and c.effective_on <= inst.as_of),0)) order by g.created_at,g.name,g.id) from horizonte.goals g where g.institution_id=p_institution),'[]'),
    'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'cat',t.category,'priority',t.priority,
      'owner',t.owner,'date',t.due_on,'done',t.done,'page',t.page) order by t.created_at,t.due_on,t.name,t.id)
      from horizonte.tasks t where t.institution_id=p_institution),'[]'),
    'scenarios',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'inputs',jsonb_build_object(
      'rate',s.rate,'withdraw',s.withdrawals,'recover',s.recovery,'extra',s.extra,'cut',s.savings)) order by s.name)
      from horizonte.scenarios s where s.institution_id=p_institution and s.term_id=term.id),'[]'));
end;
$$;

create function public.horizonte_institutions() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'name',i.name,'displayName',p.display_name) order by i.name,i.id),'[]')
  from horizonte.memberships m
  join horizonte.institutions i on i.id = m.institution_id
  join horizonte.profiles p on p.id = m.user_id
  where m.user_id = auth.uid() and m.active;
$$;
create function public.horizonte_snapshot(p_institution uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform horizonte.require_member(p_institution);
  return horizonte.snapshot(p_institution);
end;
$$;
create function public.horizonte_project(p_institution uuid, p_scenario jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform horizonte.require_member(p_institution);
  return horizonte.project(p_institution,p_scenario);
end;
$$;

revoke execute on all functions in schema horizonte from public, anon, authenticated;
revoke execute on function public.horizonte_institutions(), public.horizonte_snapshot(uuid), public.horizonte_project(uuid,jsonb)
  from public, anon, authenticated;
grant execute on function public.horizonte_institutions(), public.horizonte_snapshot(uuid), public.horizonte_project(uuid,jsonb)
  to authenticated;
do $verify$
declare signature text;
begin
  if exists (select from pg_tables where schemaname = 'horizonte' and not rowsecurity)
     or (select count(distinct tablename) from pg_policies where schemaname = 'horizonte') <> 32 then
    raise exception 'Bloque 02: faltan tablas con RLS o políticas';
  end if;
  foreach signature in array array['public.horizonte_institutions()', 'public.horizonte_snapshot(uuid)',
                                   'public.horizonte_project(uuid,jsonb)'] loop
    if has_function_privilege('anon', signature, 'EXECUTE')
       or not has_function_privilege('authenticated', signature, 'EXECUTE') then
      raise exception 'Bloque 02: privilegios inesperados para %', signature;
    end if;
  end loop;
end;
$verify$;

commit;

-- Consulta de verificación

select
  (select count(*) from pg_tables where schemaname='horizonte' and rowsecurity) as rls_tables,
  (select count(distinct tablename) from pg_policies where schemaname='horizonte') as tables_with_policies,
  to_regprocedure('public.horizonte_snapshot(uuid)') is not null as snapshot_exists,
  has_function_privilege('anon','public.horizonte_snapshot(uuid)','EXECUTE') as anon_execute,
  has_function_privilege('authenticated','public.horizonte_snapshot(uuid)','EXECUTE') as authenticated_execute;
