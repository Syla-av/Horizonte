import { useRef } from 'react'
import { useDialog } from '../components/dialog'
import { Card, Row } from '../components/ui'
import { usePlanning } from '../state/planning'

export function DataSources({ afterRestore }: { afterRestore: () => void }) {
  const { data, restore, announce } = usePlanning()
  const input = useRef<HTMLInputElement>(null)

  function exportData() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'horizonte-datos.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function importData(file: File | undefined) {
    if (!file) return
    try {
      if (await restore(await file.text())) afterRestore()
    } catch {
      announce('No se pudo leer el archivo')
    }
  }

  return <Card title="Fuentes de datos">
    <div className="note">Modo demostración: familias, obligaciones, metas y tareas sintéticas almacenadas en este navegador.</div>
    <Row label="Familias" value={data.families.length} />
    <Row label="Obligaciones" value={data.bills.length} />
    <Row label="Metas" value={data.goals.length} />
    <div className="controls">
      <button className="btn" onClick={exportData}>Exportar datos JSON</button>
      <button className="btn secondary" onClick={() => input.current?.click()}>Restaurar desde JSON</button>
      <input ref={input} aria-label="Archivo de respaldo JSON" type="file" accept=".json,application/json" hidden
        onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          void importData(file)
        }} />
    </div>
  </Card>
}

export function Settings({ afterReset }: { afterReset: () => void }) {
  const { data, dispatch, reset, announce } = usePlanning()
  const dialog = useDialog()
  return <Card title="Configuración de la demostración">
    <label className="field">Reserva operativa objetivo ($)
      <input type="number" key={data.reserve} min={0} step={0.01} defaultValue={data.reserve}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }}
        onBlur={async event => {
          const field = event.currentTarget
          if (!field.value || !field.validity.valid) {
            field.value = String(data.reserve)
            announce('Ingresa una reserva válida')
            return
          }
          if (!await dispatch({ type: 'setReserve', amount: field.valueAsNumber })) field.value = String(data.reserve)
        }} />
    </label>
    <p className="muted">Periodo fijo: febrero 2027 · USD · Datos y comunicaciones de demostración.</p>
    <button className="btn danger" onClick={() => dialog({
      title: 'Restablecer demostración', message: '¿Restablecer todos los datos de ejemplo?',
      action: 'Restablecer datos', danger: true,
      async submit() { if (await reset()) afterReset() },
    })}>Restablecer demostración</button>
  </Card>
}
