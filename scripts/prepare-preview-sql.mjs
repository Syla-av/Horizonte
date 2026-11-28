import { mkdir, readFile, writeFile } from 'node:fs/promises'

const migrations = [
  ['20261128000100_horizonte_schema.sql', 'Esquema privado, tablas y restricciones', `
do $verify$
begin
  if (select count(*) from pg_tables where schemaname = 'horizonte') <> 32
     or to_regtype('horizonte.money_amount') is null
     or has_schema_privilege('anon', 'horizonte', 'USAGE')
     or has_schema_privilege('authenticated', 'horizonte', 'USAGE') then
    raise exception 'Bloque 01: esquema, tablas o privilegios inesperados';
  end if;
end;
$verify$;`],
  ['20261128000200_horizonte_read.sql', 'RLS y funciones de lectura', `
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
$verify$;`],
  ['20261128000300_horizonte_commands.sql', 'Operaciones transaccionales y conciliación', `
do $verify$
begin
  if to_regprocedure('horizonte.check_ledger(uuid)') is null
     or has_function_privilege('anon', 'public.horizonte_execute(uuid,uuid,jsonb)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.horizonte_execute(uuid,uuid,jsonb)', 'EXECUTE') then
    raise exception 'Bloque 03: faltan funciones o los permisos son incorrectos';
  end if;
end;
$verify$;`],
  ['20261128000400_horizonte_demo.sql', 'Respaldos y demostraciones aisladas', `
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
$verify$;`],
]

const destination = new URL('../supabase/manual/', import.meta.url)
const source = async path => (await readFile(new URL(path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n').trimEnd()
const header = '-- Generado desde las migraciones originales. Regenerar con npm run prepare:preview-sql.\n'
const transaction = `begin;
set local lock_timeout = '5s';
set local statement_timeout = '60s';`
const precondition = `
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
$verify$;`
const body = await Promise.all(migrations.map(async ([name, title, check], index) =>
  `-- BLOQUE 0${index + 1} · ${title} (${name})\n${await source('../supabase/migrations/' + name)}\n${check.trimStart()}`,
))

const seed = await source('../supabase/seed.sql')
const institutionIds = `array['c017ef01-2027-4000-8000-000000000001'::uuid, 'c017ef01-2027-4000-8000-000000000002'::uuid]`
const secondInstitution = `
do $seed$
declare target uuid := 'c017ef01-2027-4000-8000-000000000002';
begin
  insert into horizonte.institutions(id, name, as_of)
  values (target, 'Colegio Horizonte B · Pruebas', '2027-02-18') on conflict (id) do nothing;
  if found then perform horizonte.load_v2(target, horizonte.demo_data()); end if;
end;
$seed$;`
const seedCheck = `
do $verify$
declare target uuid;
begin
  foreach target in array ${institutionIds} loop
    perform horizonte.check_ledger(target);
    if (select count(*) from horizonte.families where institution_id=target) <> 300 then
      raise exception 'La institución % no tiene las 300 familias de prueba esperadas', target;
    end if;
  end loop;
end;
$verify$;`
const seedResults = `
select i.id, i.name,
       (select count(*) from horizonte.families f where f.institution_id=i.id) as families,
       horizonte.totals(i.id)->>'cash' as cash,
       horizonte.project(i.id,horizonte.base_parameters())->>'end' as forecast_end
from horizonte.institutions i
where i.id=any(${institutionIds})
order by i.id;`
const verifyBaseline = `
do $verify$
declare target uuid;
begin
  foreach target in array ${institutionIds} loop
    if (horizonte.totals(target)->>'cash')::numeric is distinct from 126000
       or (horizonte.project(target,horizonte.base_parameters())->>'end')::numeric is distinct from 33116 then
      raise exception 'La caja o previsión del ensayo no coincide para %', target;
    end if;
  end loop;
end;
$verify$;`
const afterRollback = `
select to_regnamespace('horizonte') is null as schema_reverted,
       not exists (select from pg_proc p join pg_namespace n on n.oid=p.pronamespace
                   where n.nspname='public' and left(p.proname,10)='horizonte_') as public_functions_reverted;`

const closeBeforePolicies = `
-- Protección del intervalo entre las ejecuciones manuales 01 y 02.
do $safety$
declare table_name text;
begin
  for table_name in select tablename from pg_tables where schemaname='horizonte' loop
    execute format('alter table horizonte.%I enable row level security', table_name);
  end loop;
end;
$safety$;`
const requiredPrior = signature => `
do $verify$
begin
  if to_regprocedure('${signature}') is null then
    raise exception 'Falta el bloque anterior. Ejecuta los archivos en el orden indicado.';
  end if;
end;
$verify$;`
const rpcResults = signatures => `
select signature, to_regprocedure(signature) is not null as exists_in_db,
       has_function_privilege('anon', to_regprocedure(signature), 'EXECUTE') as anon_execute,
       has_function_privilege('authenticated', to_regprocedure(signature), 'EXECUTE') as authenticated_execute
from unnest(array[${signatures.map(signature => "'" + signature + "'").join(', ')}]) as rpc(signature);`
const singleBlock = (index, before, after, verification) => [
  header + '-- Ejecutar el archivo completo en una consulta del SQL Editor.',
  transaction, ...before, body[index], ...after, 'commit;', '-- Consulta de verificación', verification,
]

const files = {
  '02-ensayo-rollback.sql': [header + '-- ENSAYO. Pegar el archivo completo en una única ejecución de SQL Editor.',
    transaction, precondition, ...body, seed, secondInstitution, seedCheck, verifyBaseline, 'rollback;', afterRollback],
  '03-aplicar-migraciones.sql': [header + '-- APLICACIÓN. Ejecutar solo después de la autorización. Archivo completo en una sola ejecución.',
    transaction, precondition, ...body, 'commit;',
    `select count(*) as tables, count(*) filter (where rowsecurity) as rls_tables\nfrom pg_tables where schemaname='horizonte';`],
  '04-datos-ficticios.sql': [header + '-- SEMILLA. Ejecutar después de aplicar y verificar los cuatro bloques.',
    transaction, seed, secondInstitution, seedCheck, 'commit;', seedResults],
  'por-bloques/01-esquema.sql': singleBlock(0, [precondition], [closeBeforePolicies], `select count(*) as tables,
       count(*) filter (where rowsecurity) as rls_tables,
       has_schema_privilege('anon','horizonte','USAGE') as anon_schema_usage,
       has_schema_privilege('authenticated','horizonte','USAGE') as authenticated_schema_usage
from pg_tables where schemaname='horizonte';`),
  'por-bloques/02-rls-y-lectura.sql': singleBlock(1, [`
do $verify$
begin
  if (select count(*) from pg_tables where schemaname='horizonte' and rowsecurity) <> 32 then
    raise exception 'Falta el bloque 01 o su protección RLS. Verifica el archivo anterior.';
  end if;
end;
$verify$;`], [], `select
  (select count(*) from pg_tables where schemaname='horizonte' and rowsecurity) as rls_tables,
  (select count(distinct tablename) from pg_policies where schemaname='horizonte') as tables_with_policies,
  to_regprocedure('public.horizonte_snapshot(uuid)') is not null as snapshot_exists,
  has_function_privilege('anon','public.horizonte_snapshot(uuid)','EXECUTE') as anon_execute,
  has_function_privilege('authenticated','public.horizonte_snapshot(uuid)','EXECUTE') as authenticated_execute;`),
  'por-bloques/03-operaciones.sql': singleBlock(2, [requiredPrior('public.horizonte_snapshot(uuid)')], [],
    rpcResults(['public.horizonte_execute(uuid,uuid,jsonb)'])),
  'por-bloques/04-respaldos-y-demostracion.sql': singleBlock(3, [requiredPrior('public.horizonte_execute(uuid,uuid,jsonb)')], [],
    rpcResults(['public.horizonte_export(uuid)', 'public.horizonte_new_demo(uuid,uuid,text,jsonb)'])),
  'por-bloques/05-datos-horizonte.sql': [header + '-- SEMILLA ORIGINAL · Colegio Horizonte.',
    transaction, requiredPrior('public.horizonte_export(uuid)'), seed, 'commit;', `
select i.id, i.name,
       (select count(*) from horizonte.families f where f.institution_id=i.id) as families,
       horizonte.totals(i.id)->>'cash' as cash,
       horizonte.project(i.id,horizonte.base_parameters())->>'end' as forecast_end
from horizonte.institutions i where i.id='c017ef01-2027-4000-8000-000000000001';`],
}

if (!process.argv.includes('--check')) await mkdir(new URL('por-bloques/', destination), { recursive: true })

for (const [filename, sections] of Object.entries(files)) {
  const sql = sections.map(section => section.trimEnd()).join('\n\n') + '\n'
  const file = new URL(filename, destination)
  if (process.argv.includes('--check')) {
    if ((await readFile(file, 'utf8')).replace(/\r\n/g, '\n') !== sql)
      throw new Error(filename + ' no coincide con las migraciones originales')
  } else {
    await writeFile(file, sql)
  }
}
