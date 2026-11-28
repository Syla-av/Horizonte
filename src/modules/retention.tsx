import { CircleAlert, Heart, Target, TrendingDown } from 'lucide-react'
import { useDialog } from '../components/dialog'
import { Card, Metric, Row, Table } from '../components/ui'
import { debt, totals } from '../domain/finance'
import { forecastTuitionMonths, money } from '../domain/model'
import type { EntityId, Family } from '../domain/model'
import { usePlanning } from '../state/planning'

function RetentionOptions({ family, showPayments }: { family: Family; showPayments: (id: EntityId) => void }) {
  const { dispatch } = usePlanning()
  const dialog = useDialog()
  const id = family.id
  const gross = family.fee * forecastTuitionMonths

  function approveDiscount() {
    dialog({
      title: 'Aprobar facilidad', action: 'Aprobar facilidad',
      fields: [{ name: 'percent', label: 'Descuento para marzo–junio (%)', type: 'number', min: 0, max: 100, step: 'any', value: 20 }],
      async submit(values) { return await dispatch({ type: 'discount', id, percent: Number(values.get('percent')) }) },
    })
  }

  function confirmWithdrawal() {
    dialog({
      title: 'Confirmar retiro', message: '¿Confirmar retiro a partir de marzo? Las obligaciones previas se conservan.',
      action: 'Confirmar retiro', danger: true,
      async submit() { return await dispatch({ type: 'withdraw', id }) },
    })
  }

  return <>
    <h3>{family.name}</h3><p>{family.case}</p>
    <Row label="Ingresos futuros sin descuento" value={money(gross)} />
    <Row label="Con descuento temporal del 20%" value={money(gross * 0.8)} />
    <Row label="Si se confirma retiro" value={money(0)} />
    <Row label="Descuento vigente" value={family.discount + '%'} />
    <div className="note">Los ingresos futuros se estiman de marzo a junio. La deuda anterior se conserva. Los retiros requieren confirmación.</div>
    <div className="controls">
      <button className="btn" disabled={!family.active} onClick={approveDiscount}>Aprobar facilidad</button>
      <button className="btn secondary" onClick={() => showPayments(id)}>Ver pagos</button>
      <button className="btn danger" disabled={!family.active} onClick={confirmWithdrawal}>Confirmar retiro</button>
    </div>
  </>
}

export function Retention({ selected, select, showPayments }: {
  selected: EntityId; select: (id: EntityId) => void; showPayments: (id: EntityId) => void
}) {
  const { data } = usePlanning()
  const cases = data.families.filter(family => family.case)
  const family = cases.find(row => row.id === selected) ?? cases[0]
  const { active } = totals(data)
  const initial = data.families.length
  return <>
    <div className="grid kpis">
      <Metric label="Estudiantes activos" value={active} detail={'De ' + initial + ' iniciales'} icon={Heart} color="green" />
      <Metric label="Permanencia" value={(active / initial * 100).toFixed(1) + '%'} detail="Sin nuevas altas" icon={Target} />
      <Metric label="Casos abiertos" value={cases.filter(row => row.active).length} detail="Revisión humana" icon={CircleAlert} color="orange" />
      <Metric label="Retiros confirmados" value={initial - active} detail="Revisión institucional" icon={TrendingDown} color="red" />
    </div>
    <div className="grid two">
      <Card title="Casos de acompañamiento">
        <Table headers={['Familia', 'Situación', 'Saldo']} rows={cases.map(row => ({
          key: row.id, cells: [row.name, row.case, money(debt(row))], selected: family?.id === row.id,
          onSelect: () => select(row.id),
        }))} />
      </Card>
      <Card title="Alternativas de permanencia">
        {family ? <RetentionOptions family={family} showPayments={showPayments} /> : <div className="empty">Sin casos</div>}
      </Card>
    </div>
  </>
}
