import { channels, courses, isIsoDate, pages, paymentStatuses } from '../domain/model'
import type { Bill, Family, Goal, PlanningData, Task } from '../domain/model'
import type { DomainEvent } from '../domain/actions'

export const storageKey = 'horizonte-v2'
export interface PlanningRepository {
  load(): Promise<PlanningData | null>
  save(data: PlanningData): Promise<void>
}

export interface PlanningEvents {
  publish(event: DomainEvent): Promise<void>
}

export const localOnlyEvents: PlanningEvents = {
  async publish() {
    // Punto de extensión. La demostración ejecuta las acciones exclusivamente en local.
  },
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string'
const amount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER / 100
const integer = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
const member = (value: unknown, options: readonly string[]) => text(value) && options.includes(value)
const date = (value: unknown): value is string => text(value) && isIsoDate(value)

function validFamily(value: unknown): value is Family {
  return record(value)
    && integer(value.id, 1, Number.MAX_SAFE_INTEGER)
    && ['name', 'student', 'rep', 'phone', 'email', 'address', 'case'].every(key => text(value[key]))
    && member(value.channel, channels) && member(value.course, courses) && member(value.status, paymentStatuses)
    && amount(value.fee) && value.fee > 0 && amount(value.old)
    && typeof value.rec === 'boolean' && typeof value.active === 'boolean'
    && amount(value.discount) && value.discount <= 100
    && integer(value.agreement, 0, 12) && Array.isArray(value.logs) && value.logs.every(text)
}

function validBill(value: unknown): value is Bill {
  return Array.isArray(value) && value.length === 4 && text(value[0]) && amount(value[1])
    && integer(value[2], 1, 28) && typeof value[3] === 'boolean'
}

function validGoal(value: unknown): value is Goal {
  return record(value) && text(value.name) && amount(value.target) && value.target > 0
    && amount(value.saved) && value.saved <= value.target && date(value.date)
}

function validTask(value: unknown): value is Task {
  return record(value) && text(value.name) && text(value.cat) && text(value.owner)
    && member(value.priority, ['Alta', 'Media']) && date(value.date)
    && typeof value.done === 'boolean' && member(value.page, pages)
}

export function parsePlanningData(json: string): PlanningData {
  const data: unknown = JSON.parse(json)
  if (!record(data) || !amount(data.cash) || !amount(data.reserve)
    || !Array.isArray(data.families) || !data.families.length || !data.families.every(validFamily)
    || new Set(data.families.map(family => family.id)).size !== data.families.length
    || !Array.isArray(data.bills) || !data.bills.every(validBill)
    || !Array.isArray(data.goals) || !data.goals.length || !data.goals.every(validGoal)
    || !Array.isArray(data.tasks) || !data.tasks.every(validTask)) {
    throw new Error('Archivo no compatible')
  }
  return {
    cash: data.cash, reserve: data.reserve, families: data.families,
    bills: data.bills, goals: data.goals, tasks: data.tasks,
  }
}

export const localRepository: PlanningRepository = {
  async load() {
    const raw = window.localStorage.getItem(storageKey)
    return raw === null ? null : parsePlanningData(raw)
  },
  async save(data) {
    window.localStorage.setItem(storageKey, JSON.stringify(data))
  },
}
