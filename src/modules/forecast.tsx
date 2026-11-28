import { CircleAlert, Target, TrendingUp, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useDialog } from '../components/dialog'
import { ForecastChart, GoalRows } from '../components/finance'
import { Card, DetailLink, Metric, Row } from '../components/ui'
import { forecast, scenarioPresets, totals } from '../domain/finance'
import type { Projection, Scenario } from '../domain/finance'
import { money } from '../domain/model'
import { usePlanning } from '../state/planning'

export type Preset = keyof typeof scenarioPresets
export interface ScenarioState { preset: Preset | 'Personalizado'; inputs: Scenario; name?: string }

const presets = ['Base', 'Moderado', 'Crítico'] as const
const fields = [
  { key: 'rate', label: 'Pensiones cobradas en el mes (%)', max: 100, step: 1 },
  { key: 'withdraw', label: 'Retiros adicionales', max: 80, step: 1 },
  { key: 'recover', label: 'Recuperación de cartera actual (%)', max: 100, step: 5 },
  { key: 'extra', label: 'Gasto extraordinario ($)', max: 60_000, step: 1000 },
  { key: 'cut', label: 'Ahorro no esencial ($)', max: 10_000, step: 500 },
] as const

export function Forecast({ scenario, setScenario, showGoals }: {
  scenario: ScenarioState; setScenario: (scenario: ScenarioState) => void; showGoals: () => void
}) {
  const { data, dispatch, remote } = usePlanning()
  const dialog = useDialog()
  const { protectedFunds } = totals(data)
  const project = remote?.project
  const financial = data.financial
  const [serverProjection, setProjection] = useState<{ scenario: Scenario; result?: Projection; error?: string }>()
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!project || scenario.preset === 'Base') return
    let current = true
    const timer = window.setTimeout(() => {
      project(scenario.inputs).then(result => {
        if (current) setProjection({ scenario: scenario.inputs, result })
      }).catch(error => {
        if (current) setProjection({ scenario: scenario.inputs, error: error instanceof Error ? error.message : 'No se pudo calcular la previsión.' })
      })
    }, 150)
    return () => { current = false; window.clearTimeout(timer) }
  }, [project, scenario.inputs, scenario.preset, financial, retry])

  const matching = serverProjection?.scenario === scenario.inputs ? serverProjection : undefined
  const projection = !remote ? forecast(data, scenario.inputs)
    : scenario.preset === 'Base' ? financial?.base : matching?.result

  function saveScenario() {
    if (!remote) return
    dialog({
      title: 'Guardar escenario', action: 'Guardar escenario',
      fields: [{ name: 'name', label: 'Nombre del escenario', value: scenario.name ?? '' }],
      async submit(values) { return await remote.saveScenario(String(values.get('name')), scenario.inputs) },
    })
  }
  return <>
    <div className="grid kpis">
      <Metric label="Saldo actual" value={money(data.cash)} detail="Caja registrada" icon={Wallet} />
      <Metric label="Proyección a agosto" value={projection ? money(projection.end) : '—'} detail={'Escenario ' + (scenario.name ?? scenario.preset)} icon={TrendingUp} color="green" />
      <Metric label="Reserva y metas" value={money(protectedFunds)} detail="Fondos protegidos" icon={Target} color="purple" />
      <Metric label="Brecha máxima" value={projection ? money(projection.gap) : '—'} detail="Frente a fondos protegidos" icon={CircleAlert} color="red" />
    </div>
    <div className="grid two">
      <Card title="Previsión de liquidez">
        {projection ? <><ForecastChart balances={projection.balances} reference={protectedFunds} />
          <Row label="Meses bajo fondos protegidos" value={projection.monthsBelow} /></>
          : matching?.error ? <div className="note warning" role="alert">{matching.error}
            <button className="link" onClick={() => { setProjection(undefined); setRetry(value => value + 1) }}>Reintentar</button></div>
            : <div role="status" className="empty">Calculando previsión…</div>}
        <p className="muted">Línea morada: reserva y metas asignadas. Julio y agosto sin pensiones. Recuperación actual en marzo.</p>
      </Card>
      <Card title="Simulador de escenarios">
        <div className="controls">{presets.map(preset =>
          <button key={preset} className={'btn' + (scenario.preset === preset ? '' : ' secondary')} aria-pressed={scenario.preset === preset}
            onClick={() => setScenario({ preset, inputs: scenarioPresets[preset] })}>{preset}</button>)}</div>
        {remote && <div className="controls">
          <button className="btn secondary" onClick={saveScenario}>Guardar escenario</button>
          <select aria-label="Abrir escenario guardado" value={data.scenarios?.find(item => item.name === scenario.name)?.id ?? ''}
            onChange={event => {
              const saved = data.scenarios?.find(item => item.id === event.target.value)
              if (saved) setScenario({ preset: 'Personalizado', name: saved.name, inputs: saved.inputs })
            }}>
            <option value="">Abrir escenario guardado</option>
            {data.scenarios?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>}
        {fields.map(({ key, label, max, step }) => <label className="field" key={key}>
          <span className="range-label">{label} <b aria-hidden="true">{scenario.inputs[key]}</b></span>
          <input aria-label={label} type="range" min={0} max={max} step={step} value={scenario.inputs[key]}
            onChange={event => setScenario({ preset: 'Personalizado', name: scenario.name, inputs: { ...scenario.inputs, [key]: event.target.valueAsNumber } })} />
        </label>)}
        <div className="note">Los cambios en el simulador se aplican únicamente a la proyección.</div>
      </Card>
    </div>
    <div className="grid two">
      <Card title="Plan de contingencia">
        <Row label="Recuperar cartera actual" value={projection ? money(projection.additionalRecoverable) + ' máximo adicional' : '—'} />
        <Row label="Reducir gastos no esenciales" value="Evaluar ahorro" />
        <Row label="Posponer inversión opcional" value="Revisar metas" />
        <button className="btn" onClick={() => void dispatch({
          type: 'createTask', name: 'Evaluar contingencia de liquidez', category: 'Previsión', page: 'prevision',
        })}>Crear tarea de contingencia</button>
      </Card>
      <Card title="Impacto sobre metas" action={<DetailLink onClick={showGoals} />}>
        <GoalRows goals={data.goals} />
        {projection && <div className={'note' + (projection.gap ? ' warning' : '')}>
          {projection.gap ? 'Existe una brecha de ' + money(projection.gap) + '. Evitar nuevos aportes hasta revisar la previsión.'
            : 'Los fondos protegidos se conservan en este escenario.'}
        </div>}
      </Card>
    </div>
  </>
}
