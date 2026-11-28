-- Generado desde las migraciones originales. Regenerar con npm run prepare:preview-sql.
-- ENSAYO. Pegar el archivo completo en una única ejecución de SQL Editor.

begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';


do $verify$
begin
  if to_regnamespace('horizonte') is not null
     or exists (select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                where n.nspname='public' and left(p.proname,10)='horizonte_') then
    raise exception 'Ya existen objetos Horizonte. Detenerse y revisar el estado antes de continuar.';
  end if;
  if to_regclass('auth.users') is null or to_regprocedure('auth.uid()') is null
     or (select count(*) from pg_roles where rolname in ('anon', 'authenticated')) <> 2 then
    raise exception 'No se encontró el entorno de Supabase Auth esperado';
  end if;
end;
$verify$;

-- BLOQUE 01 · Esquema privado, tablas y restricciones (20261128000100_horizonte_schema.sql)
create schema horizonte;
revoke all on schema horizonte from public, anon, authenticated;

create domain horizonte.money_amount as numeric(14,2) check (value <> 'NaN'::numeric);

create table horizonte.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 150),
  as_of date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table horizonte.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  updated_at timestamptz not null default now()
);
create table horizonte.memberships (
  institution_id uuid not null references horizonte.institutions(id),
  user_id uuid not null references horizonte.profiles(id) on delete cascade,
  role text not null default 'admin' check (role = 'admin'),
  active boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (institution_id, user_id)
);
create index on horizonte.memberships (user_id, institution_id) where active;

create table horizonte.terms (
  institution_id uuid not null references horizonte.institutions(id),
  id uuid not null default gen_random_uuid(),
  name text not null,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  nominal_fee horizonte.money_amount not null check (nominal_fee > 0),
  operating_cost horizonte.money_amount not null check (operating_cost > 0),
  primary key (institution_id, id)
);
create table horizonte.courses (
  institution_id uuid not null references horizonte.institutions(id),
  id uuid not null default gen_random_uuid(),
  name text not null,
  position integer not null check (position > 0),
  unique (institution_id, name),
  primary key (institution_id, id)
);
create table horizonte.families (
  institution_id uuid not null references horizonte.institutions(id),
  id uuid not null default gen_random_uuid(),
  name text not null,
  legacy_number bigint,
  unique (institution_id, legacy_number),
  primary key (institution_id, id)
);
create table horizonte.representatives (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  name text not null,
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  channel text not null check (channel in ('WhatsApp','Correo','Llamada')),
  is_primary boolean not null default false,
  foreign key (institution_id, family_id) references horizonte.families,
  primary key (institution_id, id)
);
create unique index on horizonte.representatives (institution_id, family_id) where is_primary;
create table horizonte.students (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  name text not null,
  foreign key (institution_id, family_id) references horizonte.families,
  primary key (institution_id, id)
);
create index on horizonte.students (institution_id, family_id);
create table horizonte.enrollments (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  student_id uuid not null,
  term_id uuid not null,
  course_id uuid not null,
  tuition horizonte.money_amount not null check (tuition > 0),
  recurring_legacy boolean not null default false,
  withdrawn_on date,
  updated_at timestamptz not null default now(),
  foreign key (institution_id, student_id) references horizonte.students,
  foreign key (institution_id, term_id) references horizonte.terms,
  foreign key (institution_id, course_id) references horizonte.courses,
  unique (institution_id, student_id, term_id),
  primary key (institution_id, id)
);
create table horizonte.tuition_obligations (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  enrollment_id uuid not null,
  service_month date not null check (extract(day from service_month) = 1),
  due_on date not null,
  amount horizonte.money_amount not null check (amount > 0),
  updated_at timestamptz not null default now(),
  foreign key (institution_id, enrollment_id) references horizonte.enrollments,
  unique (institution_id, enrollment_id, service_month),
  primary key (institution_id, id)
);
create index on horizonte.tuition_obligations (institution_id, due_on);

create table horizonte.bank_accounts (
  institution_id uuid not null references horizonte.institutions,
  id uuid not null default gen_random_uuid(),
  name text not null,
  is_default boolean not null default false,
  primary key (institution_id, id)
);
create unique index on horizonte.bank_accounts (institution_id) where is_default;
create table horizonte.bank_movements (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  account_id uuid not null,
  occurred_on date not null,
  recorded_at timestamptz not null default now(),
  amount horizonte.money_amount not null,
  kind text not null check (kind in ('opening','collection','expense')),
  check (kind = 'opening' or (kind = 'collection' and amount > 0) or (kind = 'expense' and amount < 0)),
  foreign key (institution_id, account_id) references horizonte.bank_accounts,
  primary key (institution_id, id)
);
create index on horizonte.bank_movements (institution_id, occurred_on);
create table horizonte.receipts (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  movement_id uuid not null,
  created_by uuid references auth.users(id) on delete set null,
  foreign key (institution_id, family_id) references horizonte.families,
  foreign key (institution_id, movement_id) references horizonte.bank_movements,
  unique (institution_id, movement_id),
  primary key (institution_id, id)
);
create table horizonte.receipt_allocations (
  institution_id uuid not null,
  receipt_id uuid not null,
  obligation_id uuid not null,
  amount horizonte.money_amount not null check (amount > 0),
  foreign key (institution_id, receipt_id) references horizonte.receipts,
  foreign key (institution_id, obligation_id) references horizonte.tuition_obligations,
  primary key (institution_id, receipt_id, obligation_id)
);
create index on horizonte.receipt_allocations (institution_id, obligation_id);
create table horizonte.agreements (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  installments integer not null check (installments between 1 and 12),
  state text not null check (state in ('proposed','paid','superseded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (institution_id, family_id) references horizonte.families,
  primary key (institution_id, id)
);
create unique index on horizonte.agreements (institution_id, family_id) where state = 'proposed';
create table horizonte.agreement_obligations (
  institution_id uuid not null,
  agreement_id uuid not null,
  obligation_id uuid not null,
  foreign key (institution_id, agreement_id) references horizonte.agreements,
  foreign key (institution_id, obligation_id) references horizonte.tuition_obligations,
  primary key (institution_id, agreement_id, obligation_id)
);
create table horizonte.expenses (
  institution_id uuid not null references horizonte.institutions,
  id uuid not null default gen_random_uuid(),
  name text not null,
  due_on date not null,
  amount horizonte.money_amount not null check (amount > 0),
  updated_at timestamptz not null default now(),
  primary key (institution_id, id)
);
create index on horizonte.expenses (institution_id, due_on);
create table horizonte.payroll (
  institution_id uuid not null,
  expense_id uuid not null,
  payroll_month date not null check (extract(day from payroll_month) = 1),
  category text not null,
  foreign key (institution_id, expense_id) references horizonte.expenses,
  primary key (institution_id, expense_id)
);
create table horizonte.expense_payments (
  institution_id uuid not null,
  expense_id uuid not null,
  movement_id uuid not null,
  foreign key (institution_id, expense_id) references horizonte.expenses,
  foreign key (institution_id, movement_id) references horizonte.bank_movements,
  unique (institution_id, movement_id),
  primary key (institution_id, expense_id)
);
create table horizonte.budget_lines (
  institution_id uuid not null,
  term_id uuid not null,
  service_month date not null check (extract(day from service_month) = 1),
  planned_income horizonte.money_amount not null check (planned_income >= 0),
  legacy_collections horizonte.money_amount check (legacy_collections >= 0),
  legacy_expenses horizonte.money_amount check (legacy_expenses >= 0),
  foreign key (institution_id, term_id) references horizonte.terms,
  primary key (institution_id, term_id, service_month)
);
create table horizonte.funds (
  institution_id uuid not null references horizonte.institutions,
  id uuid not null default gen_random_uuid(),
  name text not null,
  kind text not null check (kind = 'reserve'),
  target horizonte.money_amount not null check (target >= 0),
  updated_at timestamptz not null default now(),
  unique (institution_id, kind),
  primary key (institution_id, id)
);
create table horizonte.goals (
  institution_id uuid not null references horizonte.institutions,
  id uuid not null default gen_random_uuid(),
  name text not null,
  target horizonte.money_amount not null check (target > 0),
  due_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (institution_id, id)
);
create table horizonte.goal_contributions (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  goal_id uuid not null,
  amount horizonte.money_amount not null check (amount > 0),
  effective_on date not null,
  recorded_at timestamptz not null default now(),
  foreign key (institution_id, goal_id) references horizonte.goals,
  primary key (institution_id, id)
);
create index on horizonte.goal_contributions (institution_id, goal_id);
create table horizonte.communications (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  family_id uuid not null,
  kind text not null check (kind in ('legacy','reminder','collection','agreement','retention')),
  state text not null check (state in ('recorded','simulated')),
  channel text check (channel in ('WhatsApp','Correo','Llamada')),
  effective_on date not null,
  message text not null,
  updated_at timestamptz not null default now(),
  foreign key (institution_id, family_id) references horizonte.families,
  primary key (institution_id, id)
);
create index on horizonte.communications (institution_id, family_id, effective_on);
create table horizonte.reminders (
  institution_id uuid not null,
  communication_id uuid not null,
  scheduled_on date not null,
  updated_at timestamptz not null default now(),
  foreign key (institution_id, communication_id) references horizonte.communications,
  primary key (institution_id, communication_id)
);
create table horizonte.retention_cases (
  institution_id uuid not null,
  enrollment_id uuid not null,
  state text not null check (length(trim(state)) > 0),
  updated_at timestamptz not null default now(),
  foreign key (institution_id, enrollment_id) references horizonte.enrollments,
  primary key (institution_id, enrollment_id)
);
create table horizonte.tuition_discounts (
  institution_id uuid not null,
  enrollment_id uuid not null,
  starts_on date not null,
  ends_on date not null check (ends_on >= starts_on),
  percent numeric(7,4) not null check (percent between 0 and 100),
  updated_at timestamptz not null default now(),
  foreign key (institution_id, enrollment_id) references horizonte.enrollments,
  primary key (institution_id, enrollment_id)
);
create table horizonte.alerts (
  institution_id uuid not null references horizonte.institutions,
  id uuid not null default gen_random_uuid(),
  kind text not null,
  source_key text not null,
  state text not null default 'open' check (state in ('open','resolved')),
  updated_at timestamptz not null default now(),
  unique (institution_id, kind, source_key),
  primary key (institution_id, id)
);
create table horizonte.tasks (
  institution_id uuid not null references horizonte.institutions,
  id uuid not null default gen_random_uuid(),
  alert_id uuid,
  name text not null,
  category text not null,
  priority text not null check (priority in ('Alta','Media')),
  owner text not null,
  due_on date not null,
  done boolean not null default false,
  page text not null check (page in ('inicio','pensiones','retencion','presupuesto','prevision','metas','alertas','datos','config')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (institution_id, alert_id) references horizonte.alerts,
  primary key (institution_id, id)
);
create table horizonte.scenarios (
  institution_id uuid not null,
  id uuid not null default gen_random_uuid(),
  term_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 120),
  rate numeric(5,2) not null check (rate between 0 and 100),
  withdrawals integer not null check (withdrawals between 0 and 80),
  recovery numeric(5,2) not null check (recovery between 0 and 100),
  extra horizonte.money_amount not null check (extra between 0 and 60000),
  savings horizonte.money_amount not null check (savings between 0 and 10000),
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  foreign key (institution_id, term_id) references horizonte.terms,
  unique (institution_id, term_id, name),
  primary key (institution_id, id)
);
create table horizonte.activity_events (
  institution_id uuid not null references horizonte.institutions,
  request_id uuid not null,
  actor_id uuid references auth.users(id) on delete set null,
  kind text not null,
  request_hash text not null,
  result jsonb not null,
  recorded_at timestamptz not null default now(),
  processed_at timestamptz,
  primary key (institution_id, request_id)
);
create table horizonte.demo_imports (
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  institution_id uuid not null references horizonte.institutions,
  request_hash text not null,
  primary key (user_id, request_id)
);
do $verify$
begin
  if (select count(*) from pg_tables where schemaname = 'horizonte') <> 32
     or to_regtype('horizonte.money_amount') is null
     or has_schema_privilege('anon', 'horizonte', 'USAGE')
     or has_schema_privilege('authenticated', 'horizonte', 'USAGE') then
    raise exception 'Bloque 01: esquema, tablas o privilegios inesperados';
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

do $$
declare demo uuid := 'c017ef01-2027-4000-8000-000000000001';
begin
  insert into horizonte.institutions(id,name,as_of) values(demo,'Colegio Horizonte','2027-02-18')
  on conflict (id) do nothing;
  if found then
    perform horizonte.load_v2(demo,horizonte.demo_data());
    perform horizonte.check_ledger(demo);
  end if;
end;
$$;


do $seed$
declare target uuid := 'c017ef01-2027-4000-8000-000000000002';
begin
  insert into horizonte.institutions(id, name, as_of)
  values (target, 'Colegio Horizonte B · Pruebas', '2027-02-18') on conflict (id) do nothing;
  if found then perform horizonte.load_v2(target, horizonte.demo_data()); end if;
end;
$seed$;


do $verify$
declare target uuid;
begin
  foreach target in array array['c017ef01-2027-4000-8000-000000000001'::uuid, 'c017ef01-2027-4000-8000-000000000002'::uuid] loop
    perform horizonte.check_ledger(target);
    if (select count(*) from horizonte.families where institution_id=target) <> 300 then
      raise exception 'La institución % no tiene las 300 familias de prueba esperadas', target;
    end if;
  end loop;
end;
$verify$;


do $verify$
declare target uuid;
begin
  foreach target in array array['c017ef01-2027-4000-8000-000000000001'::uuid, 'c017ef01-2027-4000-8000-000000000002'::uuid] loop
    if (horizonte.totals(target)->>'cash')::numeric is distinct from 126000
       or (horizonte.project(target,horizonte.base_parameters())->>'end')::numeric is distinct from 33116 then
      raise exception 'La caja o previsión del ensayo no coincide para %', target;
    end if;
  end loop;
end;
$verify$;

rollback;


select to_regnamespace('horizonte') is null as schema_reverted,
       not exists (select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                   where n.nspname='public' and left(p.proname,10)='horizonte_') as public_functions_reverted;
