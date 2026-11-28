-- Generado desde las migraciones originales. Regenerar con npm run prepare:preview-sql.
-- Ejecutar el archivo completo en una consulta del SQL Editor.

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


-- Protección del intervalo entre las ejecuciones manuales 01 y 02.
do $safety$
declare table_name text;
begin
  for table_name in select tablename from pg_tables where schemaname='horizonte' loop
    execute format('alter table horizonte.%I enable row level security', table_name);
  end loop;
end;
$safety$;

commit;

-- Consulta de verificación

select count(*) as tables,
       count(*) filter (where rowsecurity) as rls_tables,
       has_schema_privilege('anon','horizonte','USAGE') as anon_schema_usage,
       has_schema_privilege('authenticated','horizonte','USAGE') as authenticated_schema_usage
from pg_tables where schemaname='horizonte';
