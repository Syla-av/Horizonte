import { LayoutGrid, Receipt, TrendingDown, Wallet } from 'lucide-react'
import { BillsTable } from '../components/finance'
import { Card, DetailLink, Metric, Progress, Row } from '../components/ui'
import { budgetSummary, totals } from '../domain/finance'
import { collectionMonths, money } from '../domain/model'
import { usePlanning } from '../state/planning'

export function Budget({ openSettings }: { openSettings: () => void }) {
  const { data, dispatch } = usePlanning()
  const budget = budgetSummary(data)
  const summary = totals(data)
  const chartMax = Math.max(1, ...budget.plan, ...budget.actual)
  return <>
    <div className="grid kpis">
      <Metric label="Presupuesto anual" value={money(budget.annual)} detail="Ingresos sin descuentos" icon={Receipt} />
      <Metric label="Cobros acumulados" value={money(budget.collected)} detail="Septiembre–febrero" icon={Wallet} color="green" />
      <Metric label="Desviación de cobros" value={money(budget.variance)} detail={'Contra ' + money(budget.planned)} icon={TrendingDown} color="orange" />
      <Metric label="Gastos pagados" value={money(budget.paidExpenses)} detail="Cinco meses + febrero" icon={LayoutGrid} color="purple" />
    </div>
    <div className="grid two">
      <Card title="Presupuesto vs. cobros reales">
        {collectionMonths.map((month, index) => <div className="row" key={month}>
          <b className="budget-month">{month}</b><div className="budget-bars">
            <Progress value={budget.plan[index] / chartMax * 100} color="#b8d2ff" label={month + ' · Presupuesto · ' + money(budget.plan[index])} />
            <Progress value={budget.actual[index] / chartMax * 100} color="#0866ef" label={month + ' · Cobros efectivos · ' + money(budget.actual[index])} />
          </div><span>{money(budget.actual[index])}</span>
        </div>)}
        <p className="muted">Azul claro: presupuesto · Azul: cobros efectivos</p>
      </Card>
      <Card title="Indicadores de estabilidad">
        <Row label="Cumplimiento de cobros" value={budget.fulfillment.toFixed(1) + '%'} />
        <Row label="Reserva objetivo" value={money(data.reserve)} />
        <Row label="Cobertura de caja actual" value={budget.cashCoverage.toFixed(1) + ' meses'} />
        <Row label="Punto de equilibrio teórico" value={budget.breakEven + ' estudiantes'} />
        <Row label="Saldo sin asignar" value={money(summary.free)} />
        <div className="note">El punto de equilibrio supone cobro completo. Los indicadores de cobros y desviaciones se calculan sobre caja.</div>
      </Card>
    </div>
    <div className="grid two">
      <Card title="Obligaciones del mes"><BillsTable bills={data.bills} pay={index => void dispatch({ type: 'payBill', index })} /></Card>
      <Card title="Fondos y reservas">
        <Row label="Reserva" value={money(data.reserve)} />
        <Row label="Operación pendiente" value={money(summary.bills)} />
        <Row label="Metas" value={money(summary.goals)} />
        <Row label="Sin asignación inmediata" value={money(summary.free)} />
        <DetailLink onClick={openSettings}>Modificar reserva</DetailLink>
      </Card>
    </div>
  </>
}
