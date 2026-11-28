import { readFile, readdir } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

export const demo = 'c017ef01-2027-4000-8000-000000000001'
export const owner = 'c017ef01-2027-4000-8000-000000000011'
export const outsider = 'c017ef01-2027-4000-8000-000000000012'

export async function openFixture(onMigration = () => {}) {
  const db = new PGlite()
  const directory = new URL('../supabase/migrations/', import.meta.url)
  try {
    // PGlite ejecuta PostgreSQL. Estas funciones sustituyen el contrato de Auth en la prueba.
    await db.exec(`
      create role anon;
      create role authenticated;
      create schema auth;
      create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid;
      $$;
    `)
    for (const filename of (await readdir(directory)).sort()) {
      await db.exec(await readFile(new URL(filename, directory), 'utf8'))
      onMigration(filename)
    }
    const seed = await readFile(new URL('../supabase/seed.sql', import.meta.url), 'utf8')
    await db.exec(seed)
    await db.query('insert into auth.users values ($1),($2)', [owner, outsider])
    await db.query("insert into horizonte.profiles values ($1,'Administrador de prueba'),($2,'Otra cuenta')", [owner, outsider])
    await db.query('insert into horizonte.memberships(institution_id,user_id) values($1,$2)', [demo, owner])
    return db
  } catch (error) {
    await db.close()
    throw error
  }
}
