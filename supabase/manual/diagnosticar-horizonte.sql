-- Solo lectura. Identifica el esquema de is_member y el estado de Horizonte.
with relevant_functions as (
  select n.nspname as function_schema, p.proname as function_name,
         pg_get_function_identity_arguments(p.oid) as arguments,
         pg_get_userbyid(p.proowner) as owner, p.prosecdef as security_definer
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where p.proname='is_member'
     or (n.nspname='public' and left(p.proname,10)='horizonte_')
)
select to_regnamespace('horizonte') is not null as horizonte_schema_exists,
       (select count(*) from pg_tables where schemaname='horizonte') as horizonte_tables,
       (select count(*) from pg_tables where schemaname='horizonte' and rowsecurity) as rls_tables,
       (select count(*) from pg_policies where schemaname='horizonte') as rls_policies,
       (select coalesce(jsonb_agg(f order by function_schema,function_name,arguments),'[]')
        from relevant_functions f) as relevant_functions;
