import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const A = 'c017ef01-2027-4000-8000-000000000001'
const B = 'c017ef01-2027-4000-8000-000000000002'
const userA = randomUUID()
const userB = randomUUID()
const directory = new URL('../supabase/manual/', import.meta.url)
const read = name => readFile(new URL(name, directory), 'utf8')
const lastRows = results => results.at(-1).rows

execFileSync(process.execPath, [fileURLToPath(new URL('./prepare-preview-sql.mjs', import.meta.url)), '--check'])
const db = new PGlite()
const authFixture = `
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
    $$;
  `
try {
  await db.exec(authFixture)
  const preflight = (await db.exec(await read('01-preflight.sql'))).filter(result => result.rows.length)
  assert.equal(preflight[0].rows[0].horizonte_schema_absent, true)
  assert.equal(preflight[0].rows[0].auth_uid_present, true)
  assert.equal(+preflight[0].rows[0].public_horizonte_functions, 0)

  const rehearsal = await db.exec(await read('02-ensayo-rollback.sql'))
  assert.deepEqual(lastRows(rehearsal), [{ schema_reverted: true, public_functions_reverted: true }])
  const applied = await db.exec(await read('03-aplicar-migraciones.sql'))
  assert.deepEqual(lastRows(applied), [{ tables: 32, rls_tables: 32 }])
  await assert.rejects(db.exec(await read('03-aplicar-migraciones.sql')), /Ya existen objetos Horizonte/)
  await db.exec('rollback')

  const seed = await read('04-datos-ficticios.sql')
  const seeded = lastRows(await db.exec(seed))
  assert.deepEqual(lastRows(await db.exec(seed)), seeded)
  assert.deepEqual(seeded.map(row => [+row.families, +row.cash, +row.forecast_end]), [[300, 126000, 33116], [300, 126000, 33116]])

  await db.query("insert into auth.users values ($1,'preview-a@correo.example',now()),($2,'preview-b@correo.example',null)", [userA, userB])
  const memberships = await read('05-membresias.sql')
  await assert.rejects(db.exec(memberships), /cuenta confirmada.*preview-b@correo.example/)
  await db.exec('rollback')
  assert.equal(+(await db.query('select count(*) as total from horizonte.memberships')).rows[0].total, 0)
  await db.query('update auth.users set email_confirmed_at=now() where id=$1', [userB])
  const members = lastRows(await db.exec(memberships))
  assert.deepEqual(lastRows(await db.exec(memberships)), members)
  assert.deepEqual(members.map(row => +row.active_members), [1, 1])

  const snapshot = institution => db.query('select public.horizonte_snapshot($1)', [institution])
  await db.exec('set role anon')
  await assert.rejects(snapshot(A), { code: '42501' })
  for (const [user, own, other] of [[userA, A, B], [userB, B, A]]) {
    await db.exec('reset role; set role authenticated;')
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user])
    await snapshot(own)
    await assert.rejects(snapshot(other), { code: '42501' })
    await assert.rejects(db.query("select public.horizonte_execute($1,$2,'{\"type\":\"preview_authorization_probe\"}'::jsonb)",
      [other, randomUUID()]), { code: '42501' })
  }
  console.log('Paquete SQL verificado: 4 bloques, rollback sin residuos, 32 tablas con RLS, 2 instituciones y membresías repetibles y aislamiento en ambos sentidos.')
} catch (error) {
  console.error(error.stack, error.detail ?? '', error.where ?? '')
  process.exitCode = 1
} finally {
  await db.close()
}

const sequential = new PGlite()
const openBlock = async filename => lastRows(await sequential.exec(await read('por-bloques/' + filename)))
try {
  await sequential.exec(authFixture)
  await assert.rejects(openBlock('02-rls-y-lectura.sql'), /Falta el bloque 01/)
  await sequential.exec('rollback')
  assert.deepEqual(await openBlock('01-esquema.sql'), [{
    tables: 32, rls_tables: 32, anon_schema_usage: false, authenticated_schema_usage: false,
  }])
  assert.deepEqual(await openBlock('02-rls-y-lectura.sql'), [{
    rls_tables: 32, tables_with_policies: 32, snapshot_exists: true, anon_execute: false, authenticated_execute: true,
  }])
  for (const [filename, expectedCount] of [['03-operaciones.sql', 1], ['04-respaldos-y-demostracion.sql', 2]]) {
    const checks = await openBlock(filename)
    assert.equal(checks.length, expectedCount)
    assert.ok(checks.every(row => row.exists_in_db && !row.anon_execute && row.authenticated_execute))
  }
  const demo = await openBlock('05-datos-horizonte.sql')
  assert.deepEqual(demo.map(row => [row.name, +row.families, +row.cash, +row.forecast_end]),
    [['Colegio Horizonte', 300, 126000, 33116]])
  assert.deepEqual(await openBlock('05-datos-horizonte.sql'), demo)
  await assert.rejects(openBlock('06-admin-horizonte.sql'), /cuenta confirmada/)
  await sequential.exec('rollback')
  await sequential.query("insert into auth.users values ($1,'preview-a@correo.example',now())", [userA])
  const admin = await openBlock('06-admin-horizonte.sql')
  assert.deepEqual(admin, [{
    institution: 'Colegio Horizonte', display_name: 'Administrador de prueba A', role: 'admin', active: true,
  }])
  assert.deepEqual(await openBlock('06-admin-horizonte.sql'), admin)
  await sequential.exec('set role authenticated')
  await sequential.query("select set_config('request.jwt.claim.sub',$1,false)", [userA])
  const { rows } = await sequential.query('select public.horizonte_institutions() as institutions')
  assert.equal(rows[0].institutions[0].id, A)
  console.log('Cuatro archivos independientes, verificaciones, semilla y administrador único comprobados.')
} catch (error) {
  console.error(error.stack, error.detail ?? '', error.where ?? '')
  process.exitCode = 1
} finally {
  await sequential.close()
}
