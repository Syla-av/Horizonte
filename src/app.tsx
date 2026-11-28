import { useState } from 'react'
import { Bell, Database, Heart, Home, LayoutGrid, ListChecks, Receipt, Settings as SettingsIcon, Target, TrendingUp } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { scenarioPresets } from './domain/finance'
import { pages } from './domain/model'
import type { CollectionFilters, EntityId, Page } from './domain/model'
import { Collections } from './modules/collections'
import type { DetailTab } from './modules/collections'
import { Dashboard } from './modules/dashboard'
import { Retention } from './modules/retention'
import { Budget } from './modules/budget'
import { Forecast } from './modules/forecast'
import type { ScenarioState } from './modules/forecast'
import { Goals } from './modules/goals'
import { Tasks } from './modules/tasks'
import type { TaskFilter } from './modules/tasks'
import { DataSources, Settings } from './modules/settings'
import { usePlanning } from './state/planning'

const navigation: Record<Page, { label: string; icon: LucideIcon }> = {
  inicio: { label: 'Inicio', icon: Home },
  pensiones: { label: 'Pensiones y cobranzas', icon: Receipt },
  retencion: { label: 'Retención estudiantil', icon: Heart },
  presupuesto: { label: 'Presupuesto y finanzas', icon: LayoutGrid },
  prevision: { label: 'Previsión y escenarios', icon: TrendingUp },
  metas: { label: 'Metas e inversiones', icon: Target },
  alertas: { label: 'Alertas y tareas', icon: ListChecks },
  datos: { label: 'Fuentes de datos', icon: Database },
  config: { label: 'Configuración', icon: SettingsIcon },
}
const initialFilters: CollectionFilters = { mode: 'familias', query: '', course: '', status: '' }
const initialScenario: ScenarioState = { preset: 'Base', inputs: scenarioPresets.Base }

function Sidebar({ page, navigate }: { page: Page; navigate: (page: Page) => void }) {
  return <aside className="sidebar">
    <div className="brand">
      <svg viewBox="0 0 64 50" fill="white" aria-hidden="true">
        <path d="M32 2 2 17l30 15 30-15zM13 25v13l19 9 19-9V25L32 36z" />
        <path d="M59 20v19" stroke="white" strokeWidth="3" />
      </svg>
      <h1>Horizonte</h1><p>Resiliencia financiera<br />educativa</p>
    </div>
    <nav aria-label="Módulos de Horizonte">{pages.map(item => {
      const { label, icon: Icon } = navigation[item]
      return <div key={item}>
        {item === 'datos' && <small>ADMINISTRACIÓN</small>}
        <button className={item === page ? 'active' : ''} aria-current={item === page ? 'page' : undefined}
          aria-label={label} title={label} onClick={() => navigate(item)}>
          <Icon size={20} aria-hidden="true" /><span>{label}</span>
        </button>
      </div>
    })}</nav>
  </aside>
}

function Header({ title, pending, search, showAlerts, account }: {
  title: string; pending: number; search: (query: string) => void; showAlerts: () => void
  account?: { displayName: string; institution: string; signOut(): Promise<void> }
}) {
  const displayName = account?.displayName ?? 'Carlos Méndez'
  return <header className="app-header">
    <h2>{title}</h2>
    <div className="right">
      <form onSubmit={event => {
        event.preventDefault()
        search(String(new FormData(event.currentTarget).get('query') ?? ''))
      }}>
        <input name="query" placeholder="Buscar familia…" aria-label="Buscar familia en todo Horizonte" />
      </form>
      <button className="link detail-link" onClick={showAlerts} aria-label={'Alertas pendientes: ' + pending}>
        <Bell size={16} aria-hidden="true" /><span>{pending}</span>
      </button>
      <div className="avatar" aria-hidden="true">{displayName.split(' ').slice(0, 2).map(part => part[0]).join('').toUpperCase()}</div>
      <div className="profile"><b>{displayName}</b><div className="muted">{account?.institution ?? 'Director financiero'}</div></div>
      {account && <button className="link" onClick={() => void account.signOut()}>Cerrar sesión</button>}
    </div>
  </header>
}

export function App() {
  const { data, ready, notice, storageError, dispatch, remote } = usePlanning()
  const [page, setPage] = useState<Page>('inicio')
  const [filters, setFilters] = useState(initialFilters)
  const [selectedId, setSelectedId] = useState<EntityId>(50)
  const [tab, setTab] = useState<DetailTab>('resumen')
  const [scenario, setScenario] = useState(initialScenario)
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('Pendientes')
  const selected = data.families.some(family => family.id === selectedId) ? selectedId : data.families[0]?.id ?? selectedId

  function navigate(next: Page) {
    setPage(next)
    window.scrollTo(0, 0)
  }

  function select(id: EntityId) {
    setSelectedId(id)
    setTab('resumen')
  }

  function updateCollectionFilters(next: CollectionFilters) {
    setFilters(next)
    navigate('pensiones')
  }

  const views = {
    inicio: <Dashboard navigate={navigate} selectCourse={course => updateCollectionFilters({ ...filters, course })} />,
    pensiones: <Collections filters={filters} setFilters={setFilters} selected={selected} select={select} tab={tab} setTab={setTab}
      openCase={async id => {
        if (!await dispatch({ type: 'openCase', id })) return
        select(id)
        navigate('retencion')
      }} />,
    retencion: <Retention selected={selected} select={select} showPayments={id => { select(id); navigate('pensiones') }} />,
    presupuesto: <Budget openSettings={() => navigate('config')} />,
    prevision: <Forecast scenario={scenario} setScenario={setScenario} showGoals={() => navigate('metas')} />,
    metas: <Goals />,
    alertas: <Tasks filter={taskFilter} setFilter={setTaskFilter} navigate={navigate} />,
    datos: <DataSources afterRestore={() => setTab('resumen')} />,
    config: <Settings afterReset={() => {
      setFilters(initialFilters)
      select(50)
      setScenario(initialScenario)
      setTaskFilter('Pendientes')
      navigate('inicio')
    }} />,
  }

  return <>
    <Sidebar page={page} navigate={navigate} />
    <main className="app-main">
      <Header title={navigation[page].label} pending={data.tasks.filter(task => !task.done).length}
        search={query => updateCollectionFilters({ ...filters, mode: 'familias', query })}
        showAlerts={() => navigate('alertas')} account={remote} />
      <div className="content">
        {storageError && <div className="note warning storage-error" role="alert">{storageError}
          {remote && <button className="link" onClick={remote.refresh}>Reintentar</button>}
        </div>}
        {ready ? views[page] : !storageError && <div className="empty" role="status">Cargando Horizonte…</div>}
        <div className="footer">Horizonte · {remote ? 'Datos sintéticos en Supabase' : 'Demostración local'} · Datos ficticios</div>
      </div>
    </main>
    {notice && <div className="toast" role="status">{notice}</div>}
  </>
}
