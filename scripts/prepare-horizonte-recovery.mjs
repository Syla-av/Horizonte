import { readFile, readdir, writeFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const folder = new URL('../supabase/migrations/', import.meta.url)
const names = (await readdir(folder)).filter(name => name.endsWith('.sql')).sort()
const sources = await Promise.all(names.map(name => readFile(new URL(name, folder), 'utf8')))
const sha = "encode(sha256(convert_to(replace(p.prosrc, chr(13) || chr(10), chr(10)), 'UTF8')), 'hex')"

// Compare structure rather than owner OIDs or version-specific NOT NULL constraint rows.
const catalog = String.raw`
with objects as (
  select 'domain:' || n.nspname || '.' || t.typname as name, jsonb_build_object(
    'owner', pg_get_userbyid(t.typowner)=current_user,
    'base', format_type(t.typbasetype,t.typtypmod), 'not_null', t.typnotnull,
    'checks', (select coalesce(jsonb_agg(jsonb_build_array(c.conname,pg_get_constraintdef(c.oid),c.convalidated) order by c.conname),'[]')
               from pg_constraint c where c.contypid=t.oid)) as definition
  from pg_type t join pg_namespace n on n.oid=t.typnamespace
  where n.nspname='horizonte' and t.typtype='d'
  union all
  select 'table:' || n.nspname || '.' || r.relname, jsonb_build_object(
    'owner', pg_get_userbyid(r.relowner)=current_user, 'kind', r.relkind, 'force_rls', r.relforcerowsecurity,
    'columns', (select coalesce(jsonb_agg(jsonb_build_array(a.attname,format_type(a.atttypid,a.atttypmod),
      a.attnotnull,pg_get_expr(d.adbin,d.adrelid),a.attidentity,a.attgenerated) order by a.attnum),'[]')
      from pg_attribute a left join pg_attrdef d on (d.adrelid,d.adnum)=(a.attrelid,a.attnum)
      where a.attrelid=r.oid and a.attnum>0 and not a.attisdropped),
    'constraints', (select coalesce(jsonb_agg(jsonb_build_array(c.conname,pg_get_constraintdef(c.oid),c.convalidated) order by c.conname),'[]')
      from pg_constraint c where c.conrelid=r.oid and c.contype<>'n'),
    'triggers', (select coalesce(jsonb_agg(pg_get_triggerdef(t.oid) order by t.tgname),'[]')
      from pg_trigger t where t.tgrelid=r.oid and not t.tgisinternal))
  from pg_class r join pg_namespace n on n.oid=r.relnamespace
  where n.nspname='horizonte' and r.relkind not in ('i','I')
  union all
  select 'index:' || n.nspname || '.' || r.relname,
    jsonb_build_object('ddl',pg_get_indexdef(r.oid),'valid',i.indisvalid,'ready',i.indisready,
      'constraint',exists(select from pg_constraint c where c.conindid=r.oid and c.contype in ('p','u','x')))
  from pg_class r join pg_namespace n on n.oid=r.relnamespace join pg_index i on i.indexrelid=r.oid
  where n.nspname='horizonte'
  union all
  select 'function:' || format('%I.%I(%s)',n.nspname,p.proname,oidvectortypes(p.proargtypes)), jsonb_build_object(
    'owner',pg_get_userbyid(p.proowner)=current_user,'language',l.lanname,'kind',p.prokind,
    'returns',pg_get_function_result(p.oid),'args',pg_get_function_arguments(p.oid),
    'volatility',p.provolatile,'definer',p.prosecdef,'config',p.proconfig,
    'strict',p.proisstrict,'parallel',p.proparallel,'leakproof',p.proleakproof,'source_sha',${sha})
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace join pg_language l on l.oid=p.prolang
  where n.nspname='horizonte' or (n.nspname='public' and left(p.proname,10)='horizonte_')
  union all
  select 'policy:' || n.nspname || '.' || r.relname || '.' || p.polname, jsonb_build_object(
    'table', n.nspname || '.' || r.relname, 'name',p.polname,
    'command',p.polcmd,'permissive',p.polpermissive,'roles',
    (select jsonb_agg(case when role_id=0 then 'public' else pg_get_userbyid(role_id)::text end order by role_id)
     from unnest(p.polroles) as roles(role_id)),
    'using', pg_get_expr(p.polqual,p.polrelid), 'check',pg_get_expr(p.polwithcheck,p.polrelid))
  from pg_policy p join pg_class r on r.oid=p.polrelid join pg_namespace n on n.oid=r.relnamespace
  where n.nspname='horizonte'
)
select coalesce(jsonb_object_agg(name,definition),'{}'::jsonb) from objects`

const db = new PGlite()
let expected
const create = new Map()
const privileges = []
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    set search_path = pg_catalog;
  `)
  for (const original of sources) {
    const statements = original.replace(/\r\n/g, '\n').split(/(?=^(?:create|do|grant|revoke) )/m)
    for (const statement of statements.map(value => value.trim()).filter(Boolean)) {
      await db.exec(statement)
      const structure = /^create (domain|table) (horizonte\.\w+)/.exec(statement)
      if (structure) {
        create.set(structure[1] + ':' + structure[2], statement)
      } else if (/^create function /.test(statement)) {
        const signature = /^create function ((?:horizonte|public)\.\w+)\(([^)]*)\)/.exec(statement)
        if (!signature) throw new Error('Función sin firma reconocida')
        const args = signature[2].split(',').filter(Boolean).map(arg => arg.trim().split(/\s+/)[1])
        create.set('function:' + signature[1] + '(' + args.join(', ') + ')', statement)
      } else if (/^(grant|revoke) /.test(statement)) {
        privileges.push(statement)
      } else if (!/^(create schema horizonte;|create (?:unique )?index |do \$\$|create policy )/.test(statement)) {
        throw new Error('DDL sin tratamiento explícito: ' + statement.slice(0,120))
      }
    }
  }
  const { rows } = await db.query(catalog)
  expected = Object.values(rows[0])[0]
} finally {
  await db.close()
}

for (const [key, object] of Object.entries(expected)) {
  if (key.startsWith('index:') && !object.constraint) create.set(key, object.ddl + ';')
  if (key.startsWith('policy:')) {
    if (object.command !== 'r' || !object.permissive || object.roles.join(',') !== 'authenticated' || !object.using || object.check) {
      throw new Error('Política sin tratamiento explícito: ' + key)
    }
    create.set(key, `create policy ${object.name} on ${object.table} for select to authenticated using (${object.using});`)
  }
  if (!(key.startsWith('index:') && object.constraint) && !create.has(key))
    throw new Error('No se encontró DDL para ' + key)
}
for (const key of create.keys()) {
  if (!Object.hasOwn(expected,key)) throw new Error('Firma no encontrada en PostgreSQL: ' + key)
}

// Las tablas están en orden de FK y las funciones en el orden de los archivos originales.
const ddl = [...create].map(([name, sql]) => ({ name, sql }))
const output = `-- HORIZONTE · Instalación y recuperación de estructura
-- Generado desde: ${names.join(', ')}
-- Ejecutar completo en una consulta. Carga de demostración en 05-datos-horizonte.sql.
begin;
set local search_path = pg_catalog;
set local lock_timeout = '5s';
set local statement_timeout = '60s';
select pg_advisory_xact_lock(hashtext('horizonte:instalacion'));

do $install$
declare
  expected jsonb := $expected$${JSON.stringify(expected)}$expected$;
  steps jsonb := $steps$${JSON.stringify(ddl)}$steps$;
  inspect text := $inspect$${catalog}$inspect$;
  actual jsonb;
  step jsonb;
  mismatches text;
  table_name text;
  signature text;
begin
  if to_regclass('auth.users') is null or to_regprocedure('auth.uid()') is null
     or (select count(*) from pg_roles where rolname in ('anon','authenticated')) <> 2 then
    raise exception 'No se encontró Supabase Auth ni sus roles esperados';
  end if;
  if exists (select from pg_namespace where nspname='horizonte' and pg_get_userbyid(nspowner)<>current_user) then
    raise exception 'El esquema horizonte tiene otro propietario. Revisa el rol del SQL Editor.';
  end if;

  execute inspect into actual;
  select string_agg(obj.key, ', ' order by obj.key) into mismatches
  from jsonb_each(actual) obj where obj.value is distinct from expected->obj.key;
  if mismatches is not null then
    raise exception 'Objetos Horizonte con definiciones distintas o no reconocidas: %', mismatches
      using hint='Compara estos objetos con las migraciones originales. El instalador conserva sus definiciones.';
  end if;

  create schema if not exists horizonte;
  revoke all on schema horizonte from public, anon, authenticated;
  for step in select value from jsonb_array_elements(steps) loop
    if not (actual ? (step->>'name')) then
      execute step->>'sql';
    end if;
  end loop;

  for table_name in select tablename from pg_tables where schemaname='horizonte' loop
    execute format('alter table horizonte.%I enable row level security',table_name);
    execute format('revoke all on horizonte.%I from public, anon, authenticated',table_name);
  end loop;
  ${privileges.filter(statement => !statement.startsWith('revoke all on schema')).join('\n  ')}

  execute inspect into actual;
  if actual is distinct from expected then
    select string_agg(key, ', ' order by key) into mismatches
    from jsonb_object_keys(expected || actual) as keys(key)
    where expected->key is distinct from actual->key;
    raise exception 'La instalación no coincide con las migraciones en: %', mismatches;
  end if;
  if has_schema_privilege('anon','horizonte','USAGE')
     or has_schema_privilege('authenticated','horizonte','USAGE')
     or not has_function_privilege('authenticated','horizonte.is_member(uuid)','EXECUTE')
     or exists (select from pg_tables where schemaname='horizonte' and not rowsecurity) then
    raise exception 'La verificación final de esquema privado y RLS falló';
  end if;
  for signature in select substr(key,length('function:')+1) from jsonb_object_keys(expected) keys(key)
    where key like 'function:public.%' loop
    if has_function_privilege('anon',signature,'EXECUTE') or not has_function_privilege('authenticated',signature,'EXECUTE') then
      raise exception 'Permisos inesperados para %', signature;
    end if;
  end loop;
end;
$install$;

commit;

-- Resultado de verificación
select (select count(*) from pg_tables where schemaname='horizonte') as tables,
       (select count(*) from pg_tables where schemaname='horizonte' and rowsecurity) as rls_tables,
       (select count(*) from pg_policies where schemaname='horizonte') as rls_policies,
       (select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and left(p.proname,10)='horizonte_') as public_rpcs;
`
const destination = new URL('../supabase/manual/instalar-o-recuperar-horizonte.sql', import.meta.url)
if (process.argv.includes('--check')) {
  if ((await readFile(destination,'utf8')).replace(/\r\n/g,'\n') !== output)
    throw new Error('El instalador está desactualizado respecto a las migraciones')
} else {
  await writeFile(destination, output)
}
