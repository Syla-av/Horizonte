import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app'
import { DialogProvider } from './components/dialog'
import { PlanningProvider } from './state/planning'
import { configurationError, dataMode } from './data/supabase-config'
import './styles.css'

const SupabaseAccess = lazy(() => import('./state/access'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configurationError ? <div className="access-panel" role="alert">{configurationError}</div>
      : dataMode === 'supabase'
        ? <Suspense fallback={<div className="access-panel" role="status">Cargando acceso…</div>}><SupabaseAccess /></Suspense>
        : <PlanningProvider><DialogProvider><App /></DialogProvider></PlanningProvider>}
  </StrictMode>,
)
