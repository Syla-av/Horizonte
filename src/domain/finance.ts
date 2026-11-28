import { forecastMonths, forecastTuitionMonths, monthlyExpenses, nominalFee, roundMoney } from './model'
import type { CollectionFilters, Family, PaymentStatus, PlanningData } from './model'

export interface Scenario {
  rate: number
  withdraw: number
  recover: number
  extra: number
  cut: number
}
export interface Projection {
  balances: number[]
  minimum: number
  end: number
  gap: number
  monthsBelow: number
  additionalRecoverable: number
}
interface Totals {
  paid: number; pending: number; late: number; bills: number; goals: number
  protectedFunds: number; free: number; active: number; portfolio: number
}
interface BudgetSummary {
  actual: number[]; plan: number[]; collected: number; planned: number; annual: number
  variance: number; fulfillment: number; paidExpenses: number; cashCoverage: number; breakEven: number
}
export interface FinancialSnapshot {
  totals: Totals
  base: Projection
  prudent: number
  budget: BudgetSummary
}
export const scenarioPresets = {
  Base: { rate: 85, withdraw: 0, recover: 40, extra: 0, cut: 0 },
  Moderado: { rate: 75, withdraw: 10, recover: 25, extra: 4000, cut: 0 },
  Crítico: { rate: 60, withdraw: 30, recover: 10, extra: 10000, cut: 0 },
} as const satisfies Record<string, Scenario>

export const currentDue = (family: Family) => family.currentBalance ?? (family.status === 'Pagada' ? 0 : family.fee)
export const debt = (family: Family) => roundMoney(currentDue(family) + family.old)
export const countStatus = (families: Family[], status: PaymentStatus) =>
  families.filter(family => family.status === status).length
export const recurringDebtors = (families: Family[]) =>
  families.filter(family => family.rec && debt(family) > 0).length
const sumMoney = (values: number[]) => roundMoney(values.reduce((sum, value) => sum + value, 0))
const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es')

export function filterFamilies(families: Family[], filters: CollectionFilters) {
  const query = normalize(filters.query.trim())
  return families.filter(family => {
    const name = filters.mode === 'familias' ? family.name : family.student
    const matchesStatus = filters.status === 'Recurrente' ? family.rec : family.status === filters.status
    return (!filters.course || family.course === filters.course)
      && (!filters.status || matchesStatus)
      && normalize(name).includes(query)
  })
}

export function totals(data: PlanningData): Totals {
  if (data.financial) return data.financial.totals
  const paid = sumMoney(data.families.map(family => family.status === 'Pagada' ? family.fee : 0))
  const pending = sumMoney(data.families.map(family => family.status === 'Pendiente' ? family.fee : 0))
  const late = sumMoney(data.families.map(family => family.old + (family.status === 'En mora' ? family.fee : 0)))
  const bills = sumMoney(data.bills.map(([, amount, , paid]) => paid ? 0 : amount))
  const goals = sumMoney(data.goals.map(goal => goal.saved))
  const protectedFunds = roundMoney(data.reserve + goals)
  const free = roundMoney(data.cash - bills - protectedFunds)
  const active = data.families.filter(family => family.active).length
  return { paid, pending, late, bills, goals, protectedFunds, free, active, portfolio: roundMoney(late + pending) }
}

export function forecast(data: PlanningData, scenario: Scenario = scenarioPresets.Base): Projection {
  const summary = totals(data)
  const activeTuition = data.families.reduce((sum, family) =>
    sum + (family.active ? family.fee * (1 - family.discount / 100) : 0), 0)
  const averageTuition = summary.active > 0 ? activeTuition / summary.active : 0
  const withdrawals = Math.max(0, Math.min(scenario.withdraw, summary.active))
  const monthlyCollection = roundMoney(Math.max(0, activeTuition - withdrawals * averageTuition) * scenario.rate / 100)
  const recovered = roundMoney(summary.portfolio * scenario.recover / 100)
  let balance = roundMoney(data.cash - summary.bills)

  const balances = forecastMonths.map((_, index) => {
    const tuition = index < forecastTuitionMonths ? monthlyCollection : 0
    const adjustments = index === 0 ? recovered - scenario.extra + scenario.cut : 0
    balance = roundMoney(balance + tuition - monthlyExpenses + adjustments)
    return balance
  })
  const minimum = Math.min(...balances)
  return {
    balances, minimum,
    end: balances[balances.length - 1],
    gap: Math.max(0, roundMoney(summary.protectedFunds - minimum)),
    monthsBelow: balances.filter(value => value < summary.protectedFunds).length,
    additionalRecoverable: roundMoney(summary.portfolio - recovered),
  }
}

export function prudentContribution(data: PlanningData) {
  if (data.financial) return data.financial.prudent
  const { free, protectedFunds } = totals(data)
  return Math.max(0, Math.min(free, roundMoney(forecast(data).minimum - protectedFunds)))
}

const historicalCollections = [94_500, 52_200, 50_400, 48_600, 46_800]
const annualBudget = [94_500, ...Array<number>(9).fill(54_000)]

export function budgetSummary(data: PlanningData): BudgetSummary {
  if (data.financial) return data.financial.budget
  const actual = [...historicalCollections, totals(data).paid]
  const plan = annualBudget.slice(0, actual.length)
  const collected = sumMoney(actual)
  const planned = sumMoney(plan)
  return {
    actual, plan, collected, planned,
    annual: sumMoney(annualBudget),
    variance: roundMoney(collected - planned),
    fulfillment: collected / planned * 100,
    paidExpenses: roundMoney(205_000 + sumMoney(data.bills.map(([, amount, , paid]) => paid ? amount : 0))),
    cashCoverage: data.cash / monthlyExpenses,
    breakEven: Math.ceil(monthlyExpenses / nominalFee),
  }
}
