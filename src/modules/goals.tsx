import { Target, Wallet } from 'lucide-react'
import { useDialog } from '../components/dialog'
import { goalProgress } from '../components/finance'
import { Card, Metric, Progress, Row } from '../components/ui'
import { prudentContribution, totals } from '../domain/finance'
import { money, roundMoney } from '../domain/model'
import type { Goal } from '../domain/model'
import { usePlanning } from '../state/planning'

export function Goals() {
  const { data, dispatch, announce } = usePlanning()
  const dialog = useDialog()
  const safe = prudentContribution(data)

  function createGoal() {
    dialog({
      title: 'Nueva meta', action: 'Crear meta',
      fields: [
        { name: 'name', label: 'Nombre de la meta' },
        { name: 'target', label: 'Presupuesto objetivo ($)', type: 'number', min: 0.01, step: 0.01, value: 15_000 },
        { name: 'date', label: 'Fecha objetivo', type: 'date', value: '2027-08-31' },
      ],
      async submit(values) {
        return await dispatch({ type: 'createGoal', name: String(values.get('name')), target: Number(values.get('target')), date: String(values.get('date')) })
      },
    })
  }

  function editGoal(goal: Goal, index: number) {
    dialog({
      title: 'Editar meta', action: 'Guardar objetivo',
      fields: [{ name: 'target', label: 'Nuevo presupuesto objetivo ($)', type: 'number', min: Math.max(0.01, goal.saved), step: 0.01, value: goal.target }],
      async submit(values) { return await dispatch({ type: 'editGoal', index, amount: Number(values.get('target')) }) },
    })
  }

  function contribute(goal: Goal, index: number) {
    const max = Math.min(safe, roundMoney(goal.target - goal.saved))
    if (max <= 0) {
      announce(goal.saved === goal.target ? 'La meta ya está financiada' : 'No hay capacidad prudente adicional en el escenario base')
      return
    }
    dialog({
      title: 'Asignar recursos', action: 'Asignar aporte', message: 'Aporte máximo: ' + money(max),
      fields: [{ name: 'amount', label: 'Aporte ($)', type: 'number', min: 0.01, max, step: 0.01, value: max }],
      async submit(values) { return await dispatch({ type: 'contribute', index, amount: Number(values.get('amount')) }) },
    })
  }

  return <>
    <div className="grid kpis">
      <Metric label="Fondos asignados" value={money(totals(data).goals)} detail="Asignaciones internas" icon={Target} color="purple" />
      <Metric label="Aporte prudente adicional" value={money(safe)} detail="Según escenario base" icon={Wallet} color="green" />
    </div>
    <div className="controls"><button className="btn" onClick={createGoal}>+ Nueva meta</button></div>
    <div className="grid two">
      {data.goals.map((goal, index) => <Card key={index} title={goal.name}>
        <div className="symbol purple"><Target size={21} aria-hidden="true" /></div>
        <div className="value">{money(goal.saved)} <small className="muted">/ {money(goal.target)}</small></div>
        <Progress value={goalProgress(goal)} label={goal.name} />
        <Row label="Progreso" value={Math.round(goalProgress(goal)) + '%'} />
        <Row label="Fecha objetivo" value={goal.date} />
        <div className="controls">
          <button className="btn" onClick={() => contribute(goal, index)}>Asignar recursos</button>
          <button className="btn secondary" onClick={() => editGoal(goal, index)}>Editar meta</button>
        </div>
      </Card>)}
    </div>
    <div className="note">Los aportes reservan parte del saldo bancario para una meta. El dinero sigue en caja y se protege junto con la reserva operativa.</div>
  </>
}
