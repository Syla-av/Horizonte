begin;
create extension if not exists pgtap with schema extensions;
set search_path = extensions, public;
select plan(7);

select ok(not exists (
  select 1 from pg_catalog.pg_tables where schemaname = 'horizonte' and not rowsecurity
), 'Todas las tablas de Horizonte tienen RLS');
select ok(not has_function_privilege('anon', 'public.horizonte_snapshot(uuid)', 'EXECUTE'), 'Anon no tiene acceso a la consulta');
select ok(not has_function_privilege('anon', 'public.horizonte_execute(uuid,uuid,jsonb)', 'EXECUTE'), 'Anon no puede ejecutar operaciones');
select ok(not has_schema_privilege('authenticated', 'horizonte', 'USAGE'), 'El esquema de datos queda fuera del acceso directo');
select is((horizonte.totals('c017ef01-2027-4000-8000-000000000001')->>'cash')::numeric, 126000::numeric, 'La caja de demostración concilia');
select is((horizonte.project('c017ef01-2027-4000-8000-000000000001',horizonte.base_parameters())->>'end')::numeric,
  33116::numeric, 'La previsión mantiene la línea base');
select lives_ok($sql$ select horizonte.check_ledger('c017ef01-2027-4000-8000-000000000001') $sql$,
  'Los cobros y pagos de la semilla concilian');
select * from finish();
rollback;
