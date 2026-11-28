import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { usePlanning } from '../state/planning'

interface Field {
  name: string
  label: string
  type?: 'number' | 'date' | 'text'
  value?: string | number
  min?: number | string
  max?: number | string
  step?: number | 'any'
}
interface DialogRequest {
  title: string
  message?: string
  fields?: Field[]
  action: string
  danger?: boolean
  submit(values: FormData): void | boolean | Promise<void | boolean>
}
const DialogContext = createContext<(request: DialogRequest) => void>(() => {
  throw new Error('Los formularios requieren DialogProvider')
})

export function DialogProvider({ children }: { children: ReactNode }) {
  const [request, show] = useState<DialogRequest | null>(null)
  return <DialogContext.Provider value={show}>
    {children}
    {request && <ActionDialog request={request} close={() => show(null)} />}
  </DialogContext.Provider>
}

function ActionDialog({ request, close }: { request: DialogRequest; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const { notice } = usePlanning()

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const values = new FormData(event.currentTarget)
    setSaving(true)
    setFailed(false)
    try {
      if (await request.submit(values) === false) { setFailed(true); return }
      ref.current?.close()
      close()
    } finally {
      setSaving(false)
    }
  }

  return <dialog ref={ref} aria-labelledby="dialog-title" onCancel={event => {
    event.preventDefault()
    if (!saving) { ref.current?.close(); close() }
  }}>
    <form onSubmit={submit}>
      <h3 id="dialog-title">{request.title}</h3>
      {request.message && <p>{request.message}</p>}
      {request.fields?.map(field => <label key={field.name} className="field">
        {field.label}
        <input name={field.name} type={field.type ?? 'text'} defaultValue={field.value}
          min={field.min} max={field.max} step={field.step} required />
      </label>)}
      {failed && <p role="alert" className="note warning">{notice || 'No se pudo guardar el cambio. Puedes volver a intentarlo.'}</p>}
      <div className="controls">
        <button className={'btn' + (request.danger ? ' danger' : '')} type="submit" disabled={saving}>{request.action}</button>
        <button className="btn secondary" type="button" disabled={saving} onClick={() => { ref.current?.close(); close() }}>Cancelar</button>
      </div>
    </form>
  </dialog>
}

export const useDialog = () => useContext(DialogContext)
