import { CircleAlert, Clock3, Receipt, RefreshCw } from 'lucide-react'
import { useDialog } from '../components/dialog'
import { Card, Metric, Pill, Row, Table } from '../components/ui'
import { countStatus, debt, filterFamilies, recurringDebtors, totals } from '../domain/finance'
import { collectionMonths, courses, money, paymentStatuses } from '../domain/model'
import type { CollectionFilters, Family, StatusFilter } from '../domain/model'
import { usePlanning } from '../state/planning'

export type DetailTab = 'resumen' | 'info'

export function CourseTable({ families, select }: { families: Family[]; select: (course: string) => void }) {
  return <Table headers={['Curso', 'Pagadas', 'Pendientes', 'En mora', 'Recurrentes']} rows={courses.map(course => {
    const enrolled = families.filter(family => family.course === course)
    return {
      key: course, onSelect: () => select(course),
      cells: [course, ...paymentStatuses.map(status => countStatus(enrolled, status)), recurringDebtors(enrolled)],
    }
  })} />
}

function FamilyDetail({ family, tab, setTab, openCase }: {
  family: Family | undefined; tab: DetailTab; setTab: (tab: DetailTab) => void; openCase: (id: number) => void
}) {
  const { dispatch, announce } = usePlanning()
  const dialog = useDialog()
  if (!family) return <div className="empty">Selecciona una familia o estudiante</div>
  const { id } = family
  const balance = debt(family)

  function agreement() {
    if (balance === 0) { announce('No hay saldo pendiente'); return }
    dialog({
      title: 'Acuerdo de pago', action: 'Registrar propuesta',
      fields: [{ name: 'installments', label: 'Número de cuotas para el acuerdo (1–12)', type: 'number', min: 1, max: 12, value: 3 }],
      async submit(values) { await dispatch({ type: 'agreement', id, installments: Number(values.get('installments')) }) },
    })
  }

  return <>
    <h3>{family.name}</h3>
    <p className="muted">{family.student} · {family.course} · {family.active ? 'Estudiante activo' : 'Retiro confirmado'}</p>
    <div className="controls">
      <button className={'btn' + (tab === 'resumen' ? '' : ' secondary')} aria-pressed={tab === 'resumen'} onClick={() => setTab('resumen')}>Resumen</button>
      <button className={'btn' + (tab === 'info' ? '' : ' secondary')} aria-pressed={tab === 'info'} onClick={() => setTab('info')}>Información</button>
    </div>
    {tab === 'info' ? <>
      <Row label="Estudiante" value={family.student} />
      <Row label="Representante" value={family.rep} />
      <Row label="Teléfono" value={family.phone} />
      <Row label="Correo" value={family.email} />
      <Row label="Canal preferente" value={family.channel} />
      <Row label="Dirección" value={family.address} />
      <h4>Historial de recordatorios y mensajes</h4>
      <MessageHistory logs={family.logs} full />
      <div className="note">Información de contacto e historial de comunicaciones de la demostración.</div>
    </> : <>
      <Row label="Estudiante" value={family.student} />
      <Row label="Estado actual" value={<Pill>{family.status}</Pill>} />
      <Row label="Patrón" value={<Pill>{family.rec ? 'Recurrente' : 'Ocasional'}</Pill>} />
      <Row label="Pensión del mes" value={money(family.fee)} />
      <Row label="Saldo total pendiente" value={money(balance)} />
      <Row label="Cartera anterior" value={money(family.old)} />
      <h4>Historial de pagos</h4>
      <div className="stack">{collectionMonths.map((month, index) =>
        <Pill key={month}>{month + ' · ' + (index === 5 ? family.status : family.rec && index % 2 ? 'Retraso' : 'Pagada')}</Pill>)}</div>
      <h4>Curso de acción</h4>
      <div className="note">{balance === 0 ? 'Sin gestión pendiente.' : family.rec
        ? 'Revisar historial y evaluar un acuerdo con administración.'
        : 'Recordatorio cordial y seguimiento según vencimiento.'}</div>
      <div className="controls">
        <button className="btn" disabled={!balance} onClick={() => void dispatch({ type: 'collect', id })}>Registrar pago</button>
        <button className="btn secondary" onClick={() => void dispatch({ type: 'remind', id })}>Simular recordatorio</button>
        <button className="btn secondary" onClick={agreement}>Acuerdo de pago</button>
        <button className="btn secondary" onClick={() => openCase(id)}>Abrir acompañamiento</button>
      </div>
      <h4>Comunicaciones</h4>
      <MessageHistory logs={family.logs} />
      {family.agreement > 0 && <div className="note">
        Acuerdo propuesto: {money(balance / family.agreement)} × {family.agreement} cuotas. Propuesta pendiente de cobro.
      </div>}
    </>}
  </>
}

function MessageHistory({ logs, full }: { logs: string[]; full?: boolean }) {
  if (!logs.length) return <p className="muted">Sin comunicaciones registradas.</p>
  return logs.map((line, index) => <div className="row" key={index}>
    <span>{line}</span>{full && <span className="muted">Registrado</span>}
  </div>)
}

export function Collections({ filters, setFilters, selected, select, tab, setTab, openCase }: {
  filters: CollectionFilters; setFilters: (filters: CollectionFilters) => void
  selected: number; select: (id: number) => void; tab: DetailTab; setTab: (tab: DetailTab) => void; openCase: (id: number) => void
}) {
  const { data } = usePlanning()
  const summary = totals(data)
  const list = filterFamilies(data.families, filters)
  const family = data.families.find(row => row.id === selected)
  const byFamily = filters.mode === 'familias'
  const headers = [...(byFamily ? ['Familia', 'Estudiante'] : ['Estudiante', 'Familia']), 'Curso', 'Estado', 'Patrón', 'Saldo']
  const queryLabel = 'Buscar ' + (byFamily ? 'familia' : 'estudiante')

  return <>
    <div className="grid kpis">
      <Metric label="Cobrado este mes" value={money(summary.paid)} detail={countStatus(data.families, 'Pagada') + ' pensiones'} icon={Receipt} />
      <Metric label="Por vencer" value={money(summary.pending)} detail={countStatus(data.families, 'Pendiente') + ' obligaciones'} icon={Clock3} color="orange" />
      <Metric label="Cartera vencida" value={money(summary.late)} detail="Incluye meses anteriores" icon={CircleAlert} color="red" />
      <Metric label="Recurrentes pendientes" value={recurringDebtors(data.families)} detail="Requieren revisión" icon={RefreshCw} color="purple" />
    </div>
    <div className="detail">
      <Card title={byFamily ? 'Familias' : 'Estudiantes'}>
        <div className="controls">
          <button className={'btn' + (byFamily ? '' : ' secondary')} aria-pressed={byFamily}
            onClick={() => setFilters({ ...filters, mode: 'familias', query: '' })}>Familias</button>
          <button className={'btn' + (byFamily ? ' secondary' : '')} aria-pressed={!byFamily}
            onClick={() => setFilters({ ...filters, mode: 'estudiantes', query: '' })}>Estudiantes</button>
          <input aria-label={queryLabel} placeholder={queryLabel} value={filters.query}
            onChange={event => setFilters({ ...filters, query: event.target.value })} />
          <select aria-label="Filtrar por curso" value={filters.course} onChange={event => setFilters({ ...filters, course: event.target.value })}>
            <option value="">Todos los cursos</option>
            {courses.map(course => <option key={course}>{course}</option>)}
          </select>
          <select aria-label="Filtrar por estado de pago" value={filters.status}
            onChange={event => setFilters({ ...filters, status: event.target.value as StatusFilter })}>
            <option value="">Todos los estados</option>
            {[...paymentStatuses, 'Recurrente'].map(status => <option key={status}>{status}</option>)}
          </select>
          <button className="btn secondary" onClick={() => setFilters({ ...filters, status: 'En mora', course: '' })}>Por prioridad</button>
        </div>
        <Table headers={headers} rows={list.map(row => ({
          key: row.id, selected: selected === row.id, onSelect: () => select(row.id),
          cells: [...(byFamily ? [row.name, row.student] : [row.student, row.name]), row.course,
            <Pill>{row.status}</Pill>, <Pill>{row.rec ? 'Recurrente' : 'Ocasional'}</Pill>, money(debt(row))],
        }))} />
        <p className="muted">{list.length} registros · selecciona una fila para ver su ficha</p>
      </Card>
      <Card title="Detalle de familia"><FamilyDetail family={family} tab={tab} setTab={setTab} openCase={openCase} /></Card>
    </div>
  </>
}
