import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app'
import { DialogProvider } from './components/dialog'
import { PlanningProvider } from './state/planning'
import { hasSupabaseConfiguration, supabaseConfig } from './data/supabase-config'
import './styles.css'

const SupabaseAccess = lazy(() => import('./state/access'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {supabaseConfig ? <Suspense fallback={<div className="access-panel" role="status">Cargando acceso…</div>}><SupabaseAccess /></Suspense> : hasSupabaseConfiguration
      ? <div className="access-panel" role="alert">Completa la URL y la clave publicable de Supabase.</div>
      : <PlanningProvider><DialogProvider><App /></DialogProvider></PlanningProvider>}
  </StrictMode>,
)
