import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app'
import { DialogProvider } from './components/dialog'
import { PlanningProvider } from './state/planning'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PlanningProvider><DialogProvider><App /></DialogProvider></PlanningProvider>
  </StrictMode>,
)
