import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const target = 'https://ctkdmytjmbllythzbyxj.supabase.co'
const url = process.env.VITE_SUPABASE_URL?.trim().replace(/\/$/, '')
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const institutions = ['c017ef01-2027-4000-8000-000000000001', 'c017ef01-2027-4000-8000-000000000002']
const client = () => createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
})

try {
  assert.ok(url === target && key?.startsWith('sb_publishable_'), 'Configura la URL y la clave publicable del proyecto Preview aprobado.')
  const accounts = ['A', 'B'].map(suffix => ({
    email: process.env['HORIZONTE_PREVIEW_EMAIL_' + suffix]?.trim(),
    password: process.env['HORIZONTE_PREVIEW_PASSWORD_' + suffix],
  }))
  assert.ok(accounts.every(account => account.email?.toLowerCase().endsWith('@correo.example') && account.password),
    'Completa las cuentas ficticias de prueba en las variables de la sesión.')
  const anonymous = await client().rpc('horizonte_snapshot', { p_institution: institutions[0] })
  assert.equal(anonymous.error?.code, '42501', 'La consulta anónima debe ser denegada.')
  console.log('Consulta anónima: denegada (42501).')

  for (const [index, account] of accounts.entries()) {
    const sdk = client()
    const label = index === 0 ? 'A' : 'B'
    const { data: login, error } = await sdk.auth.signInWithPassword(account)
    assert.ok(!error && login.session, 'No se pudo iniciar sesión con la cuenta de prueba ' + label)
    try {
      const own = institutions[index]
      const other = institutions[1 - index]
      const access = await sdk.rpc('horizonte_institutions')
      assert.ok(!access.error && access.data?.length === 1 && access.data[0].id === own,
        'Membresía inesperada para la cuenta ' + label)
      const snapshot = await sdk.rpc('horizonte_snapshot', { p_institution: own })
      assert.ok(!snapshot.error && snapshot.data?.financial?.totals, 'No se pudo consultar la institución propia de ' + label)
      const deniedRead = await sdk.rpc('horizonte_snapshot', { p_institution: other })
      assert.equal(deniedRead.error?.code, '42501', 'La lectura cruzada debe ser denegada para ' + label)
      // El comando es deliberadamente desconocido. Si se saltara la autorización,
      // el despachador lo rechazaría antes de escribir datos de negocio.
      const deniedCommand = await sdk.rpc('horizonte_execute', {
        p_institution: other, p_request: randomUUID(), p_command: { type: 'preview_authorization_probe' },
      })
      assert.equal(deniedCommand.error?.code, '42501', 'La operación cruzada debe ser denegada para ' + label)
      console.log('Cuenta ' + label + ': Auth y lectura propia correctos; acceso cruzado denegado (42501).')
    } finally {
      await sdk.auth.signOut({ scope: 'local' })
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Falló la comprobación de Preview.')
  process.exitCode = 1
}
