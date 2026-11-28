import { CalendarDays, CircleAlert, Clock3, Receipt, Target, Wallet } from 'lucide-react'
import { BillsTable, ForecastChart, GoalRows, goalProgress } from '../components/finance'
import { Card, DetailLink, Metric, Pill, Row } from '../components/ui'
import { countStatus, forecast, prudentContribution, totals } from '../domain/finance'
import { money } from '../domain/model'
import type { Page } from '../domain/model'
import { usePlanning } from '../state/planning'
import { CourseTable } from './collections'

function WelcomeBanner() {
  const { data, remote } = usePlanning()
  const date = data.asOf ? new Intl.DateTimeFormat('es-EC', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(data.asOf + 'T00:00:00Z'))
    : '18 de febrero de 2027'
  return <div className="banner">
    <div><b>Buen día, {remote?.displayName.split(' ')[0] ?? 'Carlos'}</b><h1>Bienvenido a Horizonte</h1>
      <p>Gestiona, anticipa y fortalece la estabilidad de tu institución.</p>
      <p className="muted">{data.institution ?? 'Colegio Horizonte'} · {date}</p>
    </div>
    <svg viewBox="0 0 240 100" aria-hidden="true">
      <rect x="25" y="45" width="190" height="50" rx="4" fill="#ffe4a6" />
      <path d="M15 46 120 8 225 46" fill="#176de2" />
      <rect x="104" y="62" width="32" height="33" fill="#367ee9" />
      {[40, 66, 155, 181].map(x => <rect key={x} x={x} y="57" width="16" height="19" rx="2" fill="#7cb9ff" />)}
      <circle cx="120" cy="40" r="10" fill="white" />
      <path d="M120 34v7l5 2" stroke="#3576bf" fill="none" />
      <circle cx="20" cy="75" r="16" fill="#73bd83" />
      <circle cx="225" cy="75" r="16" fill="#73bd83" />
    </svg>
  </div>
}

export function Dashboard({ navigate, selectCourse }: { navigate: (page: Page) => void; selectCourse: (course: string) => void }) {
  const { data } = usePlanning()
  const summary = totals(data)
  const mainGoal = data.goals[0]
  const tasks = data.tasks.filter(task => !task.done).slice(0, 5)
  const link = (page: Page, label?: string) => <DetailLink onClick={() => navigate(page)}>{label}</DetailLink>
  return <>
    <WelcomeBanner />
    <div className="grid kpis">
      <Metric label="Pensiones cobradas" value={countStatus(data.families, 'Pagada')} detail={money(summary.paid)} icon={Receipt} />
      <Metric label="Por vencer" value={countStatus(data.families, 'Pendiente')} detail={money(summary.pending)} icon={Clock3} color="orange" />
      <Metric label="En mora" value={countStatus(data.families, 'En mora')} detail={money(summary.late) + ' cartera total'} icon={CircleAlert} color="red" />
      <Metric label="Saldo bancario" value={money(data.cash)} detail="Efectivo registrado" icon={Wallet} color="purple" />
      <Metric label="Obligaciones pendientes" value={money(summary.bills)} detail="Febrero" icon={CalendarDays} color="orange" />
      <Metric label="Meta principal" value={mainGoal ? Math.round(goalProgress(mainGoal)) + '%' : '—'}
        detail={mainGoal ? money(mainGoal.saved) : 'Sin metas registradas'} icon={Target} color="green" />
    </div>
    <div className="grid two">
      <Card title="Estado de pensiones" action={link('pensiones')}><CourseTable families={data.families} select={selectCourse} /></Card>
      <Card title="Alertas y tareas" action={link('alertas', 'Ver todas')}>
        {tasks.map((task, index) => <div className="row" key={index}>
          <div><b>{task.name}</b><div className="muted">{task.cat} · {task.date}</div></div>
          <Pill>{task.priority}</Pill><button className="link" onClick={() => navigate(task.page)}>Abrir</button>
        </div>)}
        {!tasks.length && <div className="empty">Sin tareas pendientes</div>}
      </Card>
    </div>
    <div className="grid three">
      <Card title="Obligaciones del mes" action={link('presupuesto')}><BillsTable bills={data.bills} /></Card>
      <Card title="Disponibilidad de recursos">
        <Row label="Saldo bancario" value={money(data.cash)} />
        <Row label="Compromisos del mes" value={money(summary.bills)} />
        <Row label="Reserva objetivo" value={money(data.reserve)} />
        <Row label="Metas asignadas" value={money(summary.goals)} />
        <Row label="Saldo sin asignación" value={money(summary.free)} />
        <div className="note">Asignación adicional prudente según escenario base: {money(prudentContribution(data))}</div>
      </Card>
      <Card title="Metas institucionales" action={link('metas')}><GoalRows goals={data.goals} /></Card>
    </div>
    <div className="grid two">
      <Card title="Previsión de liquidez · escenario base" action={link('prevision')}>
        <ForecastChart balances={(data.financial?.base ?? forecast(data)).balances} reference={summary.protectedFunds} />
      </Card>
      <Card title="Permanencia estudiantil" action={link('retencion')}>
        <Row label="Estudiantes activos" value={summary.active} />
        <Row label="Casos de acompañamiento" value={data.families.filter(family => family.case && family.active).length} />
        <Row label="Retiros confirmados" value={data.families.length - summary.active} />
      </Card>
    </div>
  </>
}
