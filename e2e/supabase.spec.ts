import { expect, test } from '@playwright/test'
import { demo, openFixture, owner } from '../scripts/db-fixture.mjs'

const rpcQueries = {
  horizonte_institutions: { sql: 'select public.horizonte_institutions() value', args: [] },
  horizonte_snapshot: { sql: 'select public.horizonte_snapshot($1) value', args: ['p_institution'] },
  horizonte_project: { sql: 'select public.horizonte_project($1,$2) value', args: ['p_institution','p_scenario'] },
  horizonte_execute: { sql: 'select public.horizonte_execute($1,$2,$3) value', args: ['p_institution','p_request','p_command'] },
  horizonte_export: { sql: 'select public.horizonte_export($1) value', args: ['p_institution'] },
  horizonte_new_demo: { sql: 'select public.horizonte_new_demo($1,$2,$3,$4) value', args: ['p_source','p_request','p_name','p_backup'] },
}

test('la aplicación inicia sesión, conserva los cambios y aísla la restauración', async ({ page }) => {
  const db = await openFixture()
  await db.exec('set role authenticated')
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [owner])
  const expires = Math.floor(Date.now() / 1000) + 3600
  const token = [Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url'),
    Buffer.from(JSON.stringify({ sub: owner, exp: expires, role: 'authenticated' })).toString('base64url'), 'cHJ1ZWJh'].join('.')
  const user = { id: owner, aud: 'authenticated', role: 'authenticated', email: 'admin@correo.example',
    app_metadata: { provider: 'email' }, user_metadata: {}, created_at: new Date().toISOString() }
  const cors = { 'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer',
    'access-control-allow-methods': 'POST,GET,OPTIONS' }
  const observed = new Set<string>()
  try {
    await page.route('https://supabase.horizonte.example/**', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (request.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: cors }); return }
      if (url.pathname === '/auth/v1/token') {
        await route.fulfill({ headers: cors, json: { access_token: token, token_type: 'bearer',
          refresh_token: 'fixture-refresh', expires_in: 3600, expires_at: expires, user } })
        return
      }
      if (url.pathname === '/auth/v1/logout') { await route.fulfill({ status: 204, headers: cors }); return }
      if (url.pathname === '/auth/v1/user') { await route.fulfill({ headers: cors, json: user }); return }
      const name = url.pathname.split('/').at(-1) as keyof typeof rpcQueries
      if (!Object.hasOwn(rpcQueries, name) || request.headers().authorization !== 'Bearer ' + token) {
        await route.fulfill({ status: 403, headers: cors, json: { code: '42501', message: 'Acceso denegado' } })
        return
      }
      observed.add(name)
      const { sql, args } = rpcQueries[name]
      const body = request.postDataJSON() ?? {}
      try {
        const { rows } = await db.query(sql, args.map(key => typeof body[key] === 'object' && body[key] !== null
          ? JSON.stringify(body[key]) : body[key]))
        await route.fulfill({ headers: cors, json: rows[0].value })
      } catch (error) {
        const cause = error as { code?: string; message?: string }
        await route.fulfill({ status: 400, headers: cors, json: { code: cause.code, message: cause.message } })
      }
    })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /Acceso administrativo/ })).toBeVisible()
    await page.getByLabel('Correo electrónico').fill('admin@correo.example')
    await page.getByLabel('Contraseña').fill('solo-fixture')
    await page.getByRole('button', { name: 'Iniciar sesión' }).click()
    await expect(page.getByRole('heading', { name: 'Bienvenido a Horizonte' })).toBeVisible()
    const go = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click()

    await go('Configuración')
    const reserve = page.getByLabel(/Reserva operativa/)
    await reserve.fill('42000')
    await reserve.press('Enter')
    await expect(page.getByRole('status')).toHaveText('Reserva actualizada')
    await page.reload()
    await go('Configuración')
    await expect(reserve).toHaveValue('42000')

    await go('Previsión y escenarios')
    await page.getByRole('button', { name: 'Crítico' }).click()
    await expect(page.getByRole('img', { name: /48\.056/ })).toBeVisible()
    await page.getByRole('button', { name: 'Guardar escenario' }).click()
    await page.getByLabel('Nombre del escenario').fill('Prueba de liquidez')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar escenario' }).click()
    await expect(page.getByLabel('Abrir escenario guardado').getByRole('option', { name: 'Prueba de liquidez' })).toHaveCount(1)

    await go('Pensiones y cobranzas')
    await page.getByRole('textbox', { name: 'Buscar familia', exact: true }).fill('Castillo · 006')
    await page.getByRole('row', { name: /Familia Castillo · 006/ }).click()
    await expect(page.getByRole('button', { name: 'Registrar pago' })).toBeDisabled()
    await page.getByRole('button', { name: 'Simular recordatorio' }).click()
    await expect(page.getByText(/simulado \(sin envío real\)/)).toBeVisible()

    await go('Fuentes de datos')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exportar datos JSON' }).click()
    const backup = await download
    await page.locator('input[type=file]').setInputFiles(await backup.path())
    await page.getByRole('button', { name: 'Confirmar restauración' }).click()
    const picker = page.getByRole('combobox', { name: 'Institución', exact: true })
    await expect(picker.locator('option:checked')).toHaveText('Respaldo de Horizonte')
    await go('Configuración')
    await expect(reserve).toHaveValue('42000')
    await reserve.fill('50000')
    await reserve.press('Enter')
    await expect(page.getByRole('status')).toHaveText('Reserva actualizada')
    await picker.selectOption(demo)
    await go('Configuración')
    await expect(reserve).toHaveValue('42000')
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page.getByRole('heading', { name: /Acceso administrativo/ })).toBeVisible()
    expect([...observed]).toEqual(expect.arrayContaining(Object.keys(rpcQueries)))
  } finally {
    await db.close()
  }
})
