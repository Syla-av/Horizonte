import { Check, CircleAlert, ListChecks } from 'lucide-react'
import { useDialog } from '../components/dialog'
import { Card, Metric, Pill } from '../components/ui'
import type { Page, Task } from '../domain/model'
import { usePlanning } from '../state/planning'

const filters = ['Pendientes', 'Completadas', 'Todas'] as const
export type TaskFilter = typeof filters[number]

export function Tasks({ filter, setFilter, navigate }: {
  filter: TaskFilter; setFilter: (filter: TaskFilter) => void; navigate: (page: Page) => void
}) {
  const { data, dispatch } = usePlanning()
  const dialog = useDialog()
  const pending = data.tasks.filter(task => !task.done)
  const shown = data.tasks.map((task, index) => ({ task, index })).filter(({ task }) =>
    filter === 'Todas' || task.done === (filter === 'Completadas'))

  function createTask() {
    dialog({
      title: 'Nueva tarea', action: 'Crear tarea', fields: [{ name: 'name', label: 'Nombre de la tarea' }],
      async submit(values) {
        return await dispatch({ type: 'createTask', name: String(values.get('name')), category: 'General', page: 'inicio' })
      },
    })
  }

  function assign(task: Task, index: number) {
    dialog({
      title: 'Asignar tarea', action: 'Guardar responsable',
      fields: [{ name: 'owner', label: 'Responsable', value: task.owner }],
      async submit(values) { return await dispatch({ type: 'assignTask', index, owner: String(values.get('owner')) }) },
    })
  }

  return <>
    <div className="grid kpis">
      <Metric label="Pendientes" value={pending.length} detail="Tareas activas" icon={ListChecks} />
      <Metric label="Prioritarias" value={pending.filter(task => task.priority === 'Alta').length} detail="Requieren atención" icon={CircleAlert} color="red" />
      <Metric label="Completadas" value={data.tasks.length - pending.length} detail="Seguimiento registrado" icon={Check} color="green" />
    </div>
    <Card title="Centro de alertas y tareas">
      <div className="controls">
        {filters.map(item => <button key={item} className={'btn' + (filter === item ? '' : ' secondary')} aria-pressed={filter === item}
          onClick={() => setFilter(item)}>{item}</button>)}
        <button className="btn secondary" onClick={createTask}>+ Nueva tarea</button>
      </div>
      {shown.map(({ task, index }) => <div className="row task-row" key={index}>
        <input type="checkbox" className="check" aria-label={task.name} checked={task.done}
          onChange={event => void dispatch({ type: 'toggleTask', index, done: event.target.checked })} />
        <div className="task-name"><b>{task.name}</b><div className="muted">{task.cat} · {task.owner} · {task.date}</div></div>
        <Pill>{task.priority}</Pill>
        <button className="link" onClick={() => navigate(task.page)}>Abrir módulo</button>
        <button className="link" onClick={() => assign(task, index)}>Asignar</button>
      </div>)}
      {!shown.length && <div className="empty">Sin tareas en esta vista</div>}
    </Card>
  </>
}
