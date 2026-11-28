import { CircleAlert, Target, TrendingUp, Wallet } from 'lucide-react'
import { ForecastChart, GoalRows } from '../components/finance'
import { Card, DetailLink, Metric, Row } from '../components/ui'
import { forecast, scenarioPresets, totals } from '../domain/finance'
import type { Scenario } from '../domain/finance'
import { money } from '../domain/model'
import { usePlanning } from '../state/planning'

export type Preset = keyof typeof scenarioPresets
export interface ScenarioState { preset: Preset | 'Personalizado'; inputs: Scenario }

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
  const { data, dispatch } = usePlanning()
  const { protectedFunds } = totals(data)
  const projection = forecast(data, scenario.inputs)
  return <>
    <div className="grid kpis">
      <Metric label="Saldo actual" value={money(data.cash)} detail="Caja registrada" icon={Wallet} />
      <Metric label="Proyección a agosto" value={money(projection.end)} detail={'Escenario ' + scenario.preset} icon={TrendingUp} color="green" />
      <Metric label="Reserva y metas" value={money(protectedFunds)} detail="Fondos protegidos" icon={Target} color="purple" />
      <Metric label="Brecha máxima" value={money(projection.gap)} detail="Frente a fondos protegidos" icon={CircleAlert} color="red" />
    </div>
    <div className="grid two">
      <Card title="Previsión de liquidez">
        <ForecastChart balances={projection.balances} reference={protectedFunds} />
        <Row label="Meses bajo fondos protegidos" value={projection.monthsBelow} />
        <p className="muted">Línea morada: reserva y metas asignadas. Julio y agosto sin pensiones. Recuperación actual en marzo.</p>
      </Card>
      <Card title="Simulador de escenarios">
        <div className="controls">{presets.map(preset =>
          <button key={preset} className={'btn' + (scenario.preset === preset ? '' : ' secondary')} aria-pressed={scenario.preset === preset}
            onClick={() => setScenario({ preset, inputs: scenarioPresets[preset] })}>{preset}</button>)}</div>
        {fields.map(({ key, label, max, step }) => <label className="field" key={key}>
          <span className="range-label">{label} <b aria-hidden="true">{scenario.inputs[key]}</b></span>
          <input aria-label={label} type="range" min={0} max={max} step={step} value={scenario.inputs[key]}
            onChange={event => setScenario({ preset: 'Personalizado', inputs: { ...scenario.inputs, [key]: event.target.valueAsNumber } })} />
        </label>)}
        <div className="note">Los cambios en el simulador se aplican únicamente a la proyección.</div>
      </Card>
    </div>
    <div className="grid two">
      <Card title="Plan de contingencia">
        <Row label="Recuperar cartera actual" value={money(projection.additionalRecoverable) + ' máximo adicional'} />
        <Row label="Reducir gastos no esenciales" value="Evaluar ahorro" />
        <Row label="Posponer inversión opcional" value="Revisar metas" />
        <button className="btn" onClick={() => void dispatch({
          type: 'createTask', name: 'Evaluar contingencia de liquidez', category: 'Previsión', page: 'prevision',
        })}>Crear tarea de contingencia</button>
      </Card>
      <Card title="Impacto sobre metas" action={<DetailLink onClick={showGoals} />}>
        <GoalRows goals={data.goals} />
        <div className={'note' + (projection.gap ? ' warning' : '')}>
          {projection.gap ? 'Existe una brecha de ' + money(projection.gap) + '. Evitar nuevos aportes hasta revisar la previsión.'
            : 'Los fondos protegidos se conservan en este escenario.'}
        </div>
      </Card>
    </div>
  </>
}
