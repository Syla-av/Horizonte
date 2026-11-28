import { useRef } from 'react'
import { useDialog } from '../components/dialog'
import { Card, Row } from '../components/ui'
import { usePlanning } from '../state/planning'
import { dataMode } from '../data/supabase-config'

export function DataSources({ afterRestore }: { afterRestore: () => void }) {
  const { data, restore, announce, exportBackup, remote, diagnostics } = usePlanning()
  const dialog = useDialog()
  const input = useRef<HTMLInputElement>(null)

  async function exportData() {
    try {
      const backup = await exportBackup()
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = 'horizonte-datos.json'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch {
      announce('No se pudo exportar el respaldo.')
    }
  }

  async function importData(file: File | undefined) {
    if (!file) return
    if (remote && file.size > 5_000_000) { announce('El archivo supera el tamaño permitido.'); return }
    try {
      const text = await file.text()
      if (!remote) {
        if (await restore(text)) afterRestore()
        return
      }
      dialog({
        title: 'Restaurar en una demostración nueva',
        message: 'Confirma que el respaldo contiene datos ficticios. Se abrirá una institución aislada.',
        action: 'Confirmar restauración',
        async submit() {
          const restored = await restore(text)
          if (restored) afterRestore()
          return restored
        },
      })
    } catch {
      announce('No se pudo leer el archivo')
    }
  }

  return <Card title="Fuentes de datos">
    <div className="note">{remote ? 'Datos sintéticos de la institución guardados en Supabase.'
      : 'Modo demostración: familias, obligaciones, metas y tareas sintéticas almacenadas en este navegador.'}</div>
    <h4>Estado de conexión</h4>
    <Row label="Modo de datos" value={dataMode ?? 'No configurado'} />
    <Row label="Conexión" value={diagnostics.connection === 'connected' ? 'Conectado'
      : diagnostics.connection === 'checking' ? 'Verificando' : diagnostics.connection === 'error' ? 'Error' : 'No aplica'} />
    <Row label="Proyecto Supabase" value={diagnostics.project} />
    <Row label="Variables Supabase" value={diagnostics.variablesAvailable ? 'Disponibles' : 'Faltantes'} />
    <Row label="Autenticación" value={diagnostics.authentication === 'authenticated' ? 'Autenticada'
      : diagnostics.authentication === 'checking' ? 'Verificando' : 'No aplica'} />
    <Row label="Institución activa" value={diagnostics.institution} />
    <Row label="Última consulta exitosa" value={diagnostics.lastSuccessfulQuery
      ? new Date(diagnostics.lastSuccessfulQuery).toLocaleString() : 'Ninguna'} />
    <Row label="Errores de conexión" value={diagnostics.errors} />
    {diagnostics.lastError && <p className="note warning" role="alert">{diagnostics.lastError}</p>}
    <Row label="Identificador de compilación" value={diagnostics.buildId} />
    <Row label="Integración n8n" value="No conectada (reservada al servidor)" />
    <Row label="Familias" value={new Set(data.families.map(family => family.familyId ?? family.id)).size} />
    <Row label="Obligaciones" value={data.bills.length} />
    <Row label="Metas" value={data.goals.length} />
    <div className="controls">
      <button className="btn" onClick={() => void exportData()}>Exportar datos JSON</button>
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
  const { data, dispatch, reset, announce, remote } = usePlanning()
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
      title: 'Restablecer demostración', message: remote
        ? 'Se abrirá una demostración aislada con los datos iniciales.' : '¿Restablecer todos los datos de ejemplo?',
      action: 'Restablecer datos', danger: true,
      async submit() { const restored = await reset(); if (restored) afterReset(); return restored },
    })}>Restablecer demostración</button>
  </Card>
}
