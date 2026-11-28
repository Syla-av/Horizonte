import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

execFileSync(process.execPath, [fileURLToPath(new URL('./prepare-horizonte-recovery.mjs',import.meta.url)), '--check'])
const read = path => readFile(new URL('../supabase/' + path, import.meta.url), 'utf8')
const installer = await read('manual/instalar-o-recuperar-horizonte.sql')
const seed = await read('manual/por-bloques/05-datos-horizonte.sql')
const m1 = await read('migrations/20261128000100_horizonte_schema.sql')
const m2 = await read('migrations/20261128000200_horizonte_read.sql')
const roleSql = `
  create role anon;
  create role authenticated;
  create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
  $$;
`
const expected = [{ tables: 32, rls_tables: 32, rls_policies: 32, public_rpcs: 6 }]
const verify = result => result.at(-1).rows

for (const situation of ['empty', 'first_helper', 'first_policy', 'incompatible']) {
  const db = new PGlite()
  try {
    await db.exec(roleSql)
    // Esta firma existe en otro esquema y queda fuera de la instalación.
    await db.exec('create function public.is_member(uuid) returns boolean language sql as $$ select false $$;')
    if (situation !== 'empty') {
      await db.exec(m1)
      if (situation === 'incompatible') {
        await db.exec("create function horizonte.is_member(uuid) returns boolean language sql as $$ select true $$;")
        await assert.rejects(db.exec(installer), /definiciones distintas.*horizonte.is_member\(uuid\)/)
        await db.exec('rollback')
        const { rows } = await db.query(`
          select count(*) filter (where rowsecurity)::int as rls_tables,
                 to_regprocedure('public.horizonte_snapshot(uuid)') is null as snapshot_absent,
                 horizonte.is_member(null) as previous_function
          from pg_tables where schemaname='horizonte'
        `)
        assert.deepEqual(rows,[{ rls_tables: 0, snapshot_absent: true, previous_function: true }])
        continue
      }
      await db.exec(m2.slice(0,m2.indexOf('revoke all on function')))
      if (situation === 'first_policy') {
        await db.exec(`
          alter table horizonte.institutions enable row level security;
          create policy institution_read on horizonte.institutions for select to authenticated using (horizonte.is_member(id));
          insert into horizonte.institutions(name,as_of) values('Registro previo de prueba','2027-02-18');
        `)
        // Los índices declarados por separado se recuperan si falta alguno.
        await db.exec('drop index horizonte.memberships_user_id_institution_id_idx')
      }
    }
    const before = await db.query("select to_regprocedure('horizonte.is_member(uuid)')::oid as oid")
    assert.deepEqual(verify(await db.exec(installer)), expected)
    if (situation === 'first_policy') {
      assert.deepEqual((await db.query('select name from horizonte.institutions')).rows,[{name:'Registro previo de prueba'}])
    }
    if (before.rows[0].oid !== null) {
      assert.deepEqual(await db.query("select to_regprocedure('horizonte.is_member(uuid)')::oid as oid"), before)
    }
    const populated = verify(await db.exec(seed))
    assert.deepEqual(populated.map(row => [+row.families,+row.cash,+row.forecast_end]), [[300,126000,33116]])
    assert.deepEqual(verify(await db.exec(installer)), expected)
    assert.deepEqual(verify(await db.exec(seed)), populated)
    assert.deepEqual((await db.query('select public.is_member(null) as kept')).rows,[{ kept:false }])
    await db.exec('set role anon')
    await assert.rejects(db.query("select public.horizonte_snapshot('c017ef01-2027-4000-8000-000000000001')"),{code:'42501'})
  } catch (error) {
    console.error(situation, error.stack, error.where ?? '')
    process.exitCode = 1
  } finally {
    await db.close()
  }
}
if (!process.exitCode) console.log('Instalación nueva, recuperación parcial, reejecución con datos y rechazo atómico de variantes comprobados.')
