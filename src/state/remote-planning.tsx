import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PlanningRequestError, planningService, toRemoteCommand } from '../data/supabase'
import type { Institution } from '../data/supabase'
import type { Command } from '../domain/actions'
import { money } from '../domain/model'
import type { PlanningData } from '../domain/model'
import type { Scenario } from '../domain/finance'
import { buildId, hasSupabaseVariables, supabaseProject } from '../data/supabase-config'
import type { ConnectionDiagnostics } from './planning'
import { PlanningContext } from './planning'

const empty: PlanningData = { cash: 0, reserve: 0, families: [], bills: [], goals: [], tasks: [] }
const errorText = (error: unknown) => error instanceof Error ? error.message : 'No se pudo completar la operación.'

export function RemotePlanning({ client, institution, children, openInstitution, signOut }: {
  client: SupabaseClient
  institution: Institution
  children: ReactNode
  openInstitution: (id: string) => Promise<void>
  signOut: () => Promise<void>
}) {
  const service = useMemo(() => planningService(client, institution.id), [client, institution.id])
  const [data, setData] = useState(empty)
  const [ready, setReady] = useState(false)
  const [notice, setNotice] = useState('')
  const [storageError, setStorageError] = useState('')
  const [diagnostics, setDiagnostics] = useState<ConnectionDiagnostics>({
    mode: 'supabase',
    connection: 'checking',
    project: supabaseProject,
    variablesAvailable: hasSupabaseVariables,
    authentication: 'authenticated',
    institution: institution.name,
    lastSuccessfulQuery: null,
    errors: 0,
    lastError: '',
    buildId,
    n8n: 'not_connected',
  })
  const alive = useRef(false)
  const revision = useRef(0)
  const queue = useRef(Promise.resolve())
  const timer = useRef<number | undefined>(undefined)
  const inFlight = useRef(new Set<string>())
  const uncertain = useRef(new Map<string, string>())

  function announce(message: string) {
    window.clearTimeout(timer.current)
    setNotice(message)
    timer.current = window.setTimeout(() => setNotice(''), 2600)
  }

  async function refresh() {
    const request = ++revision.current
    try {
      const snapshot = await service.load()
      if (!alive.current || revision.current !== request) return
      setData(snapshot)
      setReady(true)
      setStorageError('')
      setDiagnostics(current => ({
        ...current,
        connection: 'connected',
        lastSuccessfulQuery: new Date().toISOString(),
        lastError: '',
      }))
    } catch (error) {
      if (!alive.current || revision.current !== request) return
      const message = errorText(error)
      setStorageError(message)
      setDiagnostics(current => ({
        ...current,
        connection: 'error',
        errors: current.errors + 1,
        lastError: message,
      }))
      if (message === 'Tu cuenta ya no tiene acceso a esta institución.') {
        setData(empty)
        setReady(false)
      }
    }
  }

  useEffect(() => {
    alive.current = true
    void refresh()
    const whenVisible = () => { if (!document.hidden) void refresh() }
    const interval = window.setInterval(whenVisible, 30_000)
    window.addEventListener('focus', whenVisible)
    document.addEventListener('visibilitychange', whenVisible)
    return () => {
      alive.current = false
      revision.current += 1
      window.clearInterval(interval)
      window.clearTimeout(timer.current)
      window.removeEventListener('focus', whenVisible)
      document.removeEventListener('visibilitychange', whenVisible)
    }
  }, [service])

  function enqueue<T>(action: () => Promise<T>) {
    const result = queue.current.then(action)
    queue.current = result.then(() => undefined, () => undefined)
    return result
  }

  async function execute(command: Parameters<typeof service.execute>[0]) {
    return runWrite('command:' + JSON.stringify(command), async request => {
      const outcome = await service.execute(command, request)
      if (!alive.current) return false
      if (outcome.message) announce(outcome.message + (outcome.amount != null ? ': ' + money(outcome.amount) : ''))
      await refresh()
      return true
    })
  }

  async function runWrite(key: string, action: (request: string) => Promise<boolean>) {
    if (inFlight.current.has(key)) return false
    const request = uncertain.current.get(key) ?? crypto.randomUUID()
    inFlight.current.add(key)
    try {
      return await enqueue(async () => {
        if (!alive.current) return false
        try {
          const completed = await action(request)
          uncertain.current.delete(key)
          return completed
        } catch (error) {
          if (error instanceof PlanningRequestError && error.uncertain) uncertain.current.set(key, request)
          else uncertain.current.delete(key)
          if (alive.current) { await refresh(); announce(errorText(error)) }
          return false
        }
      })
    } finally { inFlight.current.delete(key) }
  }

  async function dispatch(command: Command) {
    try {
      return await execute(toRemoteCommand(command, data))
    } catch (error) {
      announce(errorText(error))
      return false
    }
  }

  function demo(name: string, backup: unknown) {
    return runWrite('demo:' + name + JSON.stringify(backup), async request => {
      const id = await service.newDemo(name, backup, request)
      if (!alive.current) return false
      await openInstitution(id)
      return true
    })
  }

  async function restore(text: string) {
    try {
      const backup: unknown = JSON.parse(text)
      if (!backup || typeof backup !== 'object' || Array.isArray(backup)) throw new Error('Archivo no compatible')
      return await demo('Respaldo de Horizonte', backup)
    } catch {
      announce('Archivo no compatible')
      return false
    }
  }

  return <PlanningContext.Provider value={{
    data, ready, notice, storageError, diagnostics, dispatch, restore, reset: () => demo('Demostración de Horizonte', null),
    announce, exportBackup: service.exportBackup,
    remote: {
      displayName: institution.displayName,
      institution: institution.name,
      signOut,
      refresh: () => { void refresh() },
      project: service.project,
      saveScenario: (name: string, input: Scenario) => execute({ type: 'saveScenario', name, inputs: input }),
    },
  }}>{children}</PlanningContext.Provider>
}
