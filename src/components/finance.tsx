import { forecastMonths, money } from '../domain/model'
import type { Bill, Goal } from '../domain/model'
import { Pill, Progress, Row, Table } from './ui'

export const goalProgress = (goal: Goal) => goal.saved / goal.target * 100

export function GoalRows({ goals }: { goals: Goal[] }) {
  return goals.map((goal, index) => <div key={index}>
    <h4>{goal.name}</h4>
    <Row label={money(goal.saved) + ' / ' + money(goal.target)} value={Math.round(goalProgress(goal)) + '%'} />
    <Progress value={goalProgress(goal)} label={goal.name} />
    <div className="muted">Fecha objetivo: {goal.date}</div>
  </div>)
}

export function BillsTable({ bills, pay }: { bills: Bill[]; pay?: (index: number) => void }) {
  const headers = ['Concepto', 'Monto', 'Vence', 'Estado', ...(pay ? ['Acción'] : [])]
  return <Table headers={headers} rows={bills.map(([name, amount, day, paid], index) => ({
    key: index,
    cells: [name, money(amount), typeof day === 'number' ? day + ' feb' : day, <Pill>{paid ? 'Pagado' : 'Programado'}</Pill>,
      ...(pay ? [paid ? '—' : <button className="btn secondary" aria-label={'Registrar pago de ' + name} onClick={() => pay(index)}>Registrar pago</button>] : [])],
  }))} />
}

export function ForecastChart({ balances, reference }: { balances: number[]; reference: number }) {
  const min = Math.min(0, ...balances, reference)
  const max = Math.max(1, ...balances, reference) * 1.1
  const x = (index: number) => 65 + index * 480 / (forecastMonths.length - 1)
  const y = (value: number) => 20 + (max - value) / (max - min) * 170
  const chartLabel = 'Previsión de liquidez. ' + balances.map((value, index) =>
    forecastMonths[index] + ': ' + money(value)).join('. ') + '. Fondos protegidos: ' + money(reference)
  return <svg className="chart" viewBox="0 0 570 225" role="img" aria-label={chartLabel}>
    {Array.from({ length: 5 }, (_, index) => {
      const value = max - (max - min) * index / 4
      return <g key={index}>
        <line x1="65" x2="545" y1={y(value)} y2={y(value)} stroke="#e4eaf4" />
        <text x="58" y={y(value) + 4} textAnchor="end" fontSize="10" fill="#68758d">{Math.round(value / 1000)}k</text>
      </g>
    })}
    <line x1="65" x2="545" y1={y(reference)} y2={y(reference)} stroke="#9a6beb" strokeDasharray="5 4" />
    <polyline points={balances.map((value, index) => x(index) + ',' + y(value)).join(' ')} stroke="#0866ef" strokeWidth="3" fill="none" />
    {balances.map((value, index) => <g key={forecastMonths[index]}>
      <circle cx={x(index)} cy={y(value)} r="4" fill="white" stroke="#0866ef" strokeWidth="2"><title>{money(value)}</title></circle>
      <text x={x(index)} y="211" textAnchor="middle" fontSize="11" fill="#68758d">{forecastMonths[index]}</text>
    </g>)}
  </svg>
}
