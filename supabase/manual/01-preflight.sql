-- Ejecutar en el SQL Editor del proyecto Preview confirmado.
-- La referencia del proyecto se comprueba en el Dashboard, no mediante current_database().
with public_horizonte as (
  select p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')' as signature
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and left(p.proname, 10) = 'horizonte_'
)
select current_database() as database_name,
       current_user as sql_editor_role,
       current_setting('server_version') as postgres_version,
       to_regnamespace('horizonte') is null as horizonte_schema_absent,
       to_regclass('auth.users') is not null as auth_users_present,
       to_regprocedure('auth.uid()') is not null as auth_uid_present,
       to_regclass('supabase_migrations.schema_migrations') is not null as cli_history_present,
       (select count(*) from public_horizonte) as public_horizonte_functions,
       (select coalesce(array_agg(signature order by signature), array[]::text[]) from public_horizonte) as public_function_signatures;

-- Si el primer resultado indica que hay historial, ejecutar aparte:
-- select version from supabase_migrations.schema_migrations order by version;
