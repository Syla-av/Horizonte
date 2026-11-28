import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { localOnlyEvents, localRepository, parsePlanningData } from '../data/repository'
import type { PlanningEvents, PlanningRepository } from '../data/repository'
import { applyCommand } from '../domain/actions'
import type { Command } from '../domain/actions'
import type { PlanningData } from '../domain/model'
import type { Projection, Scenario } from '../domain/finance'
import { seed } from '../domain/seed'

export interface PlanningContextValue {
  data: PlanningData
  ready: boolean
  notice: string
  storageError: string
  dispatch(command: Command): Promise<boolean>
  restore(json: string): Promise<boolean>
  reset(): Promise<boolean>
  announce(message: string): void
  exportBackup(): Promise<unknown>
  remote?: {
    displayName: string
    institution: string
    signOut(): Promise<void>
    refresh(): void
    project(input: Scenario): Promise<Projection>
    saveScenario(name: string, input: Scenario): Promise<boolean>
  }
}

export const PlanningContext = createContext<PlanningContextValue | null>(null)

export function PlanningProvider({ children, repository = localRepository, events = localOnlyEvents }: {
  children: ReactNode
  repository?: PlanningRepository
  events?: PlanningEvents
}) {
  const [data, setData] = useState(seed)
  const [ready, setReady] = useState(false)
  const [notice, setNotice] = useState('')
  const [storageError, setStorageError] = useState('')
  const current = useRef(data)
  const queue = useRef(Promise.resolve())
  const noticeTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    repository.load().then(saved => {
      if (!cancelled && saved) {
        current.current = saved
        setData(saved)
      }
    }).catch(() => {
      if (!cancelled) setStorageError('No se pudo leer el respaldo local. Se muestran los datos de demostración.')
    }).finally(() => {
      if (!cancelled) setReady(true)
    })
    return () => { cancelled = true }
  }, [repository])

  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])

  function announce(message: string) {
    window.clearTimeout(noticeTimer.current)
    setNotice(message)
    noticeTimer.current = window.setTimeout(() => setNotice(''), 2600)
  }

  function enqueue(operation: () => Promise<boolean>) {
    // Cada operación se evalúa sobre la última instantánea confirmada.
    const result = queue.current.then(operation)
    queue.current = result.then(() => undefined, () => undefined)
    return result
  }

  async function persist(next: PlanningData) {
    try {
      await repository.save(next)
      current.current = next
      setData(next)
      setStorageError('')
      return true
    } catch {
      setStorageError('No se guardó el cambio. Comprueba que el almacenamiento local esté disponible.')
      return false
    }
  }

  function dispatch(command: Command) {
    return enqueue(async () => {
      const outcome = applyCommand(current.current, command)
      if (outcome.data !== current.current && !await persist(outcome.data)) return false
      if (outcome.message) announce(outcome.message)
      if (outcome.event) {
        void events.publish(outcome.event).catch(() => announce('El cambio se guardó. Falló el registro del evento.'))
      }
      return true
    })
  }

  function restore(json: string) {
    return enqueue(async () => {
      let next: PlanningData
      try {
        next = parsePlanningData(json)
      } catch {
        announce('Archivo no compatible')
        return false
      }
      if (!await persist(next)) return false
      announce('Datos restaurados')
      return true
    })
  }

  function reset() {
    return enqueue(async () => {
      if (!await persist(seed())) return false
      announce('Datos restablecidos')
      return true
    })
  }

  return <PlanningContext.Provider value={{ data, ready, notice, storageError, dispatch, restore, reset, announce,
    async exportBackup() { return current.current },
  }}>
    {children}
  </PlanningContext.Provider>
}

export function usePlanning() {
  const value = useContext(PlanningContext)
  if (!value) throw new Error('El estado de Horizonte requiere PlanningProvider')
  return value
}
