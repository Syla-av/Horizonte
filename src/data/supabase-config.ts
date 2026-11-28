import { resolveDataConfiguration } from './data-mode'

export const dataConfiguration = resolveDataConfiguration(
  import.meta.env.VITE_DATA_MODE,
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
)
export const dataMode = dataConfiguration.mode
export const configurationError = dataConfiguration.error
export const hasSupabaseVariables = dataConfiguration.hasSupabaseVariables
export const supabaseConfig = dataConfiguration.supabaseConfig
export const supabaseProject = supabaseConfig ? new URL(supabaseConfig.url).hostname : 'No configurado'
export const buildId = import.meta.env.VITE_BUILD_ID?.trim() || 'Sin configurar'
