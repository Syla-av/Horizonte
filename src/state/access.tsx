import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { App } from '../app'
import { DialogProvider } from '../components/dialog'
import { Card } from '../components/ui'
import { listInstitutions, PlanningRequestError, supabase } from '../data/supabase'
import type { Institution } from '../data/supabase'
import { RemotePlanning } from './remote-planning'

export default function SupabaseAccess() {
  return supabase ? <Access client={supabase} /> : <div className="access-panel" role="alert">La configuración de Supabase no es válida.</div>
}

export function Access({ client }: { client: SupabaseClient }) {
  const [session, setSession] = useState<Session | null>()
  const [institutions, setInstitutions] = useState<Institution[]>([])
  const [selected, setSelected] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(true)
  const [loadedFor, setLoadedFor] = useState<string>()
  const [signingIn, setSigningIn] = useState(false)
  const userId = session?.user.id

  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((_event, current) => { setSession(current) })
    return () => data.subscription.unsubscribe()
  }, [client])

  useEffect(() => {
    let current = true
    setInstitutions([])
    setSelected('')
    if (!userId) return
    setError('')
    setChecking(true)
    listInstitutions(client).then(items => {
      if (current) { setInstitutions(items); setSelected(items[0]?.id ?? ''); setLoadedFor(userId) }
    }).catch(error => {
      if (current) setError(error instanceof PlanningRequestError && error.message.includes('acceso')
        ? 'authorization' : 'connection')
    }).finally(() => { if (current) setChecking(false) })
    return () => { current = false }
  }, [client, userId])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setSigningIn(true)
    setError('')
    try {
      const { error } = await client.auth.signInWithPassword({
        email: String(values.get('email')).trim(), password: String(values.get('password')),
      })
      if (error) setError(error.status === 0 || (error.status != null && error.status >= 500)
        ? 'Error de conexión: Supabase Auth no está disponible.'
        : 'Error de autenticación: verifica las credenciales de la cuenta.')
    } catch {
      setError('Error de conexión: no se pudo contactar con Supabase Auth.')
    } finally { setSigningIn(false) }
  }

  async function signOut() {
    const { error } = await client.auth.signOut({ scope: 'local' })
    if (error) setError('No se pudo cerrar la sesión.')
  }

  const institution = loadedFor === userId ? institutions.find(item => item.id === selected) : undefined
  if (session === undefined) return <div className="access-panel" role="status">Verificando sesión…</div>
  if (!session) return <div className="access-panel">
    <Card title="Horizonte · Acceso administrativo">
      <form onSubmit={login}>
        <label className="field">Correo electrónico<input name="email" type="email" autoComplete="username" required /></label>
        <label className="field">Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <p role="alert">{error}</p>}
        <button className="btn" disabled={signingIn}>Iniciar sesión</button>
      </form>
    </Card>
  </div>
  if (!institution) return <div className="access-panel">
    <Card title="Acceso institucional">
      {checking ? <p role="status">Consultando instituciones…</p>
        : <p role="alert">{error === 'connection'
          ? 'Error de conexión: no se pudo verificar la membresía en Supabase.'
          : error === 'authorization'
            ? 'Error de autorización: Supabase rechazó el acceso a la institución.'
          : 'Error de autorización: tu cuenta no tiene una membresía activa en ninguna institución.'}</p>}
      <button className="btn secondary" onClick={() => void signOut()}>Cerrar sesión</button>
    </Card>
  </div>
  return <>
    {(institutions.length > 1 || error) && <div className="institution-picker">
      {institutions.length > 1 && <label>Institución <select aria-label="Institución" value={selected} onChange={event => setSelected(event.target.value)}>
        {institutions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
      {error && <p role="alert">{error}</p>}
    </div>}
    <RemotePlanning key={session.user.id + institution.id} client={client} institution={institution} signOut={signOut}
      openInstitution={async id => {
        const items = await listInstitutions(client)
        setInstitutions(items)
        setSelected(id)
      }}>
      <DialogProvider><App /></DialogProvider>
    </RemotePlanning>
  </>
}
