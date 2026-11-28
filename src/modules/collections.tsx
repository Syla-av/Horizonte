import { CircleAlert, Clock3, Receipt, RefreshCw } from 'lucide-react'
import { useDialog } from '../components/dialog'
import { Card, Metric, Pill, Row, Table } from '../components/ui'
import { countStatus, currentDue, debt, filterFamilies, recurringDebtors, totals } from '../domain/finance'
import { collectionMonths, courses, money, paymentStatuses } from '../domain/model'
import type { CollectionFilters, EntityId, Family, StatusFilter } from '../domain/model'
import { usePlanning } from '../state/planning'

export type DetailTab = 'resumen' | 'info'

export function CourseTable({ families, select }: { families: Family[]; select: (course: string) => void }) {
  const { data } = usePlanning()
  return <Table headers={['Curso', 'Pagadas', 'Pendientes', 'En mora', 'Recurrentes']} rows={(data.courses ?? courses).map(course => {
    const enrolled = families.filter(family => family.course === course)
    return {
      key: course, onSelect: () => select(course),
      cells: [course, ...paymentStatuses.map(status => countStatus(enrolled, status)), recurringDebtors(enrolled)],
    }
  })} />
}

function FamilyDetail({ family, siblings, byFamily, tab, setTab, openCase }: {
  family: Family | undefined; siblings: Family[]; byFamily: boolean; tab: DetailTab
  setTab: (tab: DetailTab) => void; openCase: (id: EntityId) => void
}) {
  const { data, dispatch, announce, remote } = usePlanning()
  const dialog = useDialog()
  if (!family) return <div className="empty">Selecciona una familia o estudiante</div>
  const { id } = family
  const balance = debt(family)
  const agreementBalance = family.agreementBalance ?? balance
  const history = family.history

  function collect() {
    if (!remote) { void dispatch({ type: 'collect', id }); return }
    dialog({
      title: 'Registrar pago', action: 'Registrar pago',
      fields: [{ name: 'date', label: 'Fecha efectiva de cobro', type: 'date', value: data.asOf, max: data.asOf }],
      async submit(values) {
        return await dispatch({ type: 'collect', id, scope: byFamily ? 'family' : 'student', date: String(values.get('date')) })
      },
    })
  }

  function agreement() {
    if ((family?.familyOutstanding ?? balance) === 0) { announce('No hay saldo pendiente'); return }
    dialog({
      title: 'Acuerdo de pago', action: 'Registrar propuesta',
      fields: [{ name: 'installments', label: 'Número de cuotas para el acuerdo (1–12)', type: 'number', min: 1, max: 12, value: 3 }],
      async submit(values) { return await dispatch({ type: 'agreement', id, installments: Number(values.get('installments')) }) },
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
      {family.representatives?.slice(1).map((rep, index) => <div key={index}>
        <h4>{rep.name}</h4><Row label="Teléfono" value={rep.phone} /><Row label="Correo" value={rep.email} />
        <Row label="Canal preferente" value={rep.channel} /><Row label="Dirección" value={rep.address} />
      </div>)}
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
      <div className="stack">{history ? history.map((item, index) =>
        <Pill key={index}>{item.month.slice(0, 7) + ' · ' + item.status}</Pill>) : collectionMonths.map((month, index) =>
        <Pill key={month}>{month + ' · ' + (index === 5 ? family.status : family.rec && index % 2 ? 'Retraso' : 'Pagada')}</Pill>)}</div>
      <h4>Curso de acción</h4>
      <div className="note">{balance === 0 ? 'Sin gestión pendiente.' : family.rec
        ? 'Revisar historial y evaluar un acuerdo con administración.'
        : 'Recordatorio cordial y seguimiento según vencimiento.'}</div>
      <div className="controls">
        <button className="btn" disabled={!balance} onClick={collect}>Registrar pago</button>
        <button className="btn secondary" onClick={() => void dispatch({ type: 'remind', id })}>Simular recordatorio</button>
        <button className="btn secondary" onClick={agreement}>Acuerdo de pago</button>
        {(siblings.length > 1 ? siblings : [family]).map(student =>
          <button key={student.id} className="btn secondary" onClick={() => openCase(student.id)}>
            Abrir acompañamiento{siblings.length > 1 ? ' · ' + student.student : ''}
          </button>)}
      </div>
      <h4>Comunicaciones</h4>
      <MessageHistory logs={family.logs} />
      {family.agreement > 0 && <div className="note">
        Acuerdo propuesto: {money(agreementBalance / family.agreement)} × {family.agreement} cuotas. Propuesta pendiente de cobro.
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
  selected: EntityId; select: (id: EntityId) => void; tab: DetailTab; setTab: (tab: DetailTab) => void; openCase: (id: EntityId) => void
}) {
  const { data } = usePlanning()
  const summary = totals(data)
  const byFamily = filters.mode === 'familias'
  const groups = new Map<EntityId, Family[]>()
  for (const row of data.families) {
    const group = row.familyId ?? row.id
    const members = groups.get(group) ?? []
    members.push(row)
    groups.set(group, members)
  }
  const groupMatches = new Set(filterFamilies(data.families, { ...filters, status: '' }).map(row => row.familyId ?? row.id))
  const list = byFamily
    ? filterFamilies([...groups].filter(([key]) => groupMatches.has(key)).map(([, rows]) => summarizeFamily(rows)),
      { ...filters, course: '', query: '' })
    : filterFamilies(data.families, filters)
  const student = data.families.find(row => row.id === selected)
  const siblings = student && byFamily ? groups.get(student.familyId ?? student.id) ?? [] : []
  const family = siblings.length ? summarizeFamily(siblings, selected) : student
  const headers = [...(byFamily ? ['Familia', 'Estudiante'] : ['Estudiante', 'Familia']), 'Curso', 'Estado', 'Patrón', 'Saldo']
  const queryLabel = 'Buscar ' + (byFamily ? 'familia' : 'estudiante')

  return <>
    <div className="grid kpis">
      <Metric label={data.asOf ? 'Cobrado por pensiones del mes' : 'Cobrado este mes'} value={money(summary.paid)} detail={countStatus(data.families, 'Pagada') + ' pensiones'} icon={Receipt} />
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
            {(data.courses ?? courses).map(course => <option key={course}>{course}</option>)}
          </select>
          <select aria-label="Filtrar por estado de pago" value={filters.status}
            onChange={event => setFilters({ ...filters, status: event.target.value as StatusFilter })}>
            <option value="">Todos los estados</option>
            {[...paymentStatuses, 'Recurrente'].map(status => <option key={status}>{status}</option>)}
          </select>
          <button className="btn secondary" onClick={() => setFilters({ ...filters, status: 'En mora', course: '' })}>Por prioridad</button>
        </div>
        <Table headers={headers} rows={list.map(row => ({
          key: row.id, selected: selected === row.id || Boolean(byFamily && row.familyId && row.familyId === student?.familyId), onSelect: () => select(row.id),
          cells: [...(byFamily ? [row.name, row.student] : [row.student, row.name]), row.course,
            <Pill>{row.status}</Pill>, <Pill>{row.rec ? 'Recurrente' : 'Ocasional'}</Pill>, money(debt(row))],
        }))} />
        <p className="muted">{list.length} registros · selecciona una fila para ver su ficha</p>
      </Card>
      <Card title="Detalle de familia"><FamilyDetail family={family} siblings={siblings} byFamily={byFamily} tab={tab} setTab={setTab} openCase={openCase} /></Card>
    </div>
  </>
}

function summarizeFamily(students: Family[], selected?: EntityId): Family {
  if (students.length === 1) return students[0]
  return {
    ...students[0],
    id: selected ?? students[0].id,
    student: students.map(student => student.student).join(', '),
    course: [...new Set(students.map(student => student.course))].join(', ') as Family['course'],
    active: students.some(student => student.active),
    rec: students.some(student => student.rec),
    status: students.some(student => student.status === 'En mora') ? 'En mora'
      : students.some(student => student.status === 'Pendiente') ? 'Pendiente' : 'Pagada',
    currentBalance: students.reduce((sum, student) => sum + currentDue(student), 0),
    fee: students.reduce((sum, student) => sum + student.fee, 0),
    old: students.reduce((sum, student) => sum + student.old, 0),
    history: students.flatMap(student => student.history ?? []),
  }
}
