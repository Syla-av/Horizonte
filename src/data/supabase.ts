import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Command } from '../domain/actions'
import type { Projection, Scenario } from '../domain/finance'
import type { PlanningData } from '../domain/model'
import { supabaseConfig } from './supabase-config'

export interface Institution {
  id: string
  name: string
  displayName: string
}

type Snapshot = Omit<PlanningData, 'bills'> & {
  expenses: { id: string; name: string; amount: number; dueOn: string; paid: boolean }[]
}
type RemoteCommand = Record<string, unknown> & { type: string }
type Rpc = {
  horizonte_institutions: [undefined, Institution[]]
  horizonte_snapshot: [{ p_institution: string }, Snapshot]
  horizonte_project: [{ p_institution: string; p_scenario: Scenario }, Projection]
  horizonte_execute: [{ p_institution: string; p_request: string; p_command: RemoteCommand }, { message?: string; amount?: number }]
  horizonte_export: [{ p_institution: string }, unknown]
  horizonte_new_demo: [{ p_source: string; p_request: string; p_name: string; p_backup: unknown }, string]
}

export const supabase = supabaseConfig ? createClient(supabaseConfig.url, supabaseConfig.key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
}) : undefined

export class PlanningRequestError extends Error {
  constructor(message: string, readonly uncertain: boolean) { super(message) }
}

async function call<Name extends keyof Rpc>(client: SupabaseClient, name: Name, args: Rpc[Name][0]): Promise<Rpc[Name][1]> {
  const { data, error, status } = await client.rpc(name, args)
  if (error) {
    const messages: Record<string, string> = {
      '42501': 'Tu cuenta ya no tiene acceso a esta institución.',
      '23505': 'La operación ya está registrada o entra en conflicto con otro cambio.',
      '23514': 'La operación no cumple las reglas de integridad.',
      'P0002': 'El registro solicitado ya no está disponible.',
    }
    if (error.code === '22023') throw new Error(error.message)
    if (error.code === '23505' && error.message === 'La obligación ya está pagada') throw new Error(error.message)
    throw new PlanningRequestError(
      messages[error.code] ?? 'No se pudo completar la operación en Supabase.',
      status === 0 || status >= 500,
    )
  }
  return data as Rpc[Name][1]
}

export const listInstitutions = (client: SupabaseClient) => call(client, 'horizonte_institutions', undefined)

export function toRemoteCommand(command: Command, data: PlanningData): RemoteCommand {
  if ('id' in command) {
    const { id, ...fields } = command
    return { ...fields, target: id }
  }
  if ('index' in command) {
    const { index, ...fields } = command
    let target: string | undefined
    if (command.type === 'payBill') target = data.bills[index]?.[4]
    else if (command.type === 'editGoal' || command.type === 'contribute') target = data.goals[index]?.id
    else target = data.tasks[index]?.id
    if (!target) throw new Error('El registro seleccionado ya no está disponible.')
    return { ...fields, target }
  }
  if (command.type === 'createGoal') return { ...command, amount: command.target, target: undefined }
  return command
}

export function planningService(client: SupabaseClient, institution: string) {
  const context = { p_institution: institution }
  return {
    async load(): Promise<PlanningData> {
      const { expenses, ...snapshot } = await call(client, 'horizonte_snapshot', context)
      if (!snapshot || !Array.isArray(snapshot.families) || !Array.isArray(snapshot.goals)
        || !Array.isArray(snapshot.tasks) || !Array.isArray(snapshot.courses)
        || !snapshot.financial || typeof snapshot.cash !== 'number' || typeof snapshot.reserve !== 'number'
        || !Array.isArray(expenses)) {
        throw new PlanningRequestError('Supabase devolvió una respuesta de institución incompleta o inválida.', false)
      }
      return { ...snapshot, bills: expenses.map(expense => [expense.name, expense.amount, expense.dueOn, expense.paid, expense.id]) }
    },
    execute(command: RemoteCommand, request: string) {
      return call(client, 'horizonte_execute', { ...context, p_command: command, p_request: request })
    },
    project(scenario: Scenario) {
      return call(client, 'horizonte_project', { ...context, p_scenario: scenario })
    },
    exportBackup() {
      return call(client, 'horizonte_export', context)
    },
    newDemo(name: string, backup: unknown, request: string) {
      return call(client, 'horizonte_new_demo', { p_source: institution, p_request: request, p_name: name, p_backup: backup })
    },
  }
}
