import { describe, expect, it } from 'vitest'
import { applyCommand } from './actions'
import { budgetSummary, debt, filterFamilies, forecast, prudentContribution, scenarioPresets, totals } from './finance'
import { seed } from './seed'
import { parsePlanningData } from '../data/repository'

describe('indicadores financieros', () => {
  it('reconcilia el escenario base con la caja de febrero y los fondos protegidos', () => {
    const data = seed()
    expect(totals(data)).toMatchObject({
      paid: 43_200, pending: 6480, late: 7560, portfolio: 14_040, bills: 36_100, goals: 18_000,
      protectedFunds: 59_000, free: 30_900, active: 300,
    })
    expect(forecast(data)).toEqual({
      balances: [100_416, 105_316, 110_216, 115_116, 74_116, 33_116],
      minimum: 33_116, end: 33_116, gap: 25_884, monthsBelow: 1, additionalRecoverable: 8424,
    })
    expect(prudentContribution(data)).toBe(0)
  })

  it('deriva presupuesto, gastos pagados y equilibrio de sus datos de origen', () => {
    const data = seed()
    expect(budgetSummary(data)).toMatchObject({
      annual: 580_500, planned: 364_500, collected: 335_700, variance: -28_800, paidExpenses: 209_900, breakEven: 228,
    })
    data.bills = [['Pago de prueba', 123.45, 18, true], ['Vence pronto', 200, 24, false]]
    expect(budgetSummary(data).paidExpenses).toBe(205_123.45)
  })

  it('estima retiros al promedio neto y aplica ajustes puntuales solo en marzo', () => {
    const data = seed()
    data.families = data.families.slice(0, 3)
    data.families[0].discount = 50
    data.families[2].active = false
    const scenario = { rate: 100, withdraw: 1, recover: 0, extra: 1000, cut: 200 }
    const balances = forecast(data, scenario).balances
    expect(balances).toEqual([48_235, 7370, -33_495, -74_360, -115_360, -156_360])
    expect(forecast(data, { ...scenario, withdraw: 80 }).balances)
      .toEqual(forecast(data, { ...scenario, withdraw: 2 }).balances)
    expect(forecast(data, scenario).gap).toBe(215_360)
  })

  it('mantiene intacta la planificación cuando se cambia el escenario', () => {
    const data = seed()
    const snapshot = structuredClone(data)
    expect(forecast(data, scenarioPresets.Crítico).end).toBe(-48_056)
    expect(forecast(data, scenarioPresets.Moderado).end).toBe(10)
    expect(data).toEqual(snapshot)
    expect(prudentContribution(data)).toBe(0)
  })

  it('conserva centavos en el saldo y el aporte', () => {
    const data = { ...seed(), cash: 200_000.25 }
    expect(prudentContribution(data)).toBe(48_116.25)
    const goal = { name: 'Meta de prueba', target: 100_000, date: '2027-08-31' }
    const withGoal = applyCommand(data, { type: 'createGoal', ...goal }).data
    expect(applyCommand(withGoal, { type: 'contribute', index: 2, amount: 48_116.26 }).data).toBe(withGoal)
    const contributed = applyCommand(withGoal, { type: 'contribute', index: 2, amount: 48_116.25 }).data
    expect(contributed.goals[2].saved).toBe(48_116.25)
    expect(contributed.cash).toBe(data.cash)
    expect(prudentContribution(contributed)).toBe(0)
    expect(applyCommand(contributed, { type: 'editGoal', index: 2, amount: 40_000 }).data).toBe(contributed)
  })
})

describe('operaciones relacionadas', () => {
  it('registra acuerdo y recordatorio sin efectivo y cobra una sola vez', () => {
    const data = seed()
    const proposed = applyCommand(data, { type: 'agreement', id: 50, installments: 3 }).data
    const reminded = applyCommand(proposed, { type: 'remind', id: 50 }).data
    expect(reminded.cash).toBe(data.cash)
    expect(reminded.tasks).toHaveLength(6)
    expect(reminded.families[49].logs[0]).toContain('sin envío real')
    const collected = applyCommand(reminded, { type: 'collect', id: 50 })
    expect(collected.event).toEqual({ type: 'family.paymentRecorded', familyId: 50, amount: 540 })
    expect(collected.data.cash).toBe(126_540)
    expect(totals(collected.data)).toMatchObject({ paid: 43_380, late: 7020 })
    expect(collected.data.families[49]).toMatchObject({ status: 'Pagada', old: 0, agreement: 0 })
    expect(applyCommand(collected.data, { type: 'collect', id: 50 }).data).toBe(collected.data)
  })

  it('preserva deuda al aplicar descuento futuro y confirmar retiro', () => {
    const data = seed()
    const reviewed = applyCommand(data, { type: 'openCase', id: 49 }).data
    expect(reviewed.tasks).toHaveLength(5)
    expect(applyCommand(reviewed, { type: 'openCase', id: 49 }).data).toBe(reviewed)
    const discounted = applyCommand(reviewed, { type: 'discount', id: 49, percent: 20 }).data
    expect(forecast(discounted).end).toBe(32_993.6)
    const withdrawn = applyCommand(discounted, { type: 'withdraw', id: 49 }).data
    expect(withdrawn.families[48].active).toBe(false)
    expect(debt(withdrawn.families[48])).toBe(360)
    expect(totals(withdrawn)).toMatchObject({ active: 299, portfolio: 14_040 })
    expect(forecast(withdrawn).end).toBe(32_504)
  })

  it('paga una obligación una sola vez y comprueba saldo suficiente', () => {
    const data = seed()
    const lowCash = { ...data, cash: 1 }
    expect(applyCommand(lowCash, { type: 'payBill', index: 0 })).toEqual({ data: lowCash, message: 'Saldo insuficiente' })
    const paid = applyCommand(data, { type: 'payBill', index: 0 }).data
    expect(paid.cash).toBe(104_750)
    expect(paid.bills[0][3]).toBe(true)
    expect(totals(paid).free).toBe(totals(data).free)
    expect(forecast(paid)).toEqual(forecast(data))
    expect(applyCommand(paid, { type: 'payBill', index: 0 }).data).toBe(paid)
  })

  it('combina filtros de entidad, curso y estado, incluidos nombres con tilde', () => {
    const { families } = seed()
    const matches = filterFamilies(families, { mode: 'estudiantes', query: 'renata', course: '5.º Básica', status: 'En mora' })
    expect(matches.map(family => family.id)).toEqual([150])
    expect(filterFamilies(families, { mode: 'familias', query: 'munoz', course: '', status: '' })).toHaveLength(20)
  })

  it('valida respaldos completos con el formato v2', () => {
    const data = seed()
    data.families[0].email = 'familia.gómez1@correo.com'
    expect(parsePlanningData(JSON.stringify(data))).toEqual(data)
    expect(() => parsePlanningData(JSON.stringify({ ...data, families: [...data.families, data.families[0]] }))).toThrow()
    expect(() => parsePlanningData(JSON.stringify({ ...data, bills: [['Incompleta', 10]] }))).toThrow()
    expect(() => parsePlanningData(JSON.stringify({ ...data, goals: [{ name: 'X', target: 2, saved: 0, date: '2027-02-30' }] }))).toThrow()
  })
})
