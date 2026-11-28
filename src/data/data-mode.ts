export type DataMode = 'demo' | 'supabase'

export interface DataConfiguration {
  mode?: DataMode
  hasSupabaseVariables: boolean
  supabaseConfig?: { url: string; key: string }
  error?: string
}

function validUrl(value: string) {
  try {
    const parsed = new URL(value)
    return !parsed.username && !parsed.password && !parsed.search && !parsed.hash
      && (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)))
  } catch { return false }
}

export function resolveDataConfiguration(mode: string | undefined, url: string | undefined, key: string | undefined): DataConfiguration {
  const selectedMode = mode?.trim()
  const supabaseUrl = url?.trim()
  const publishableKey = key?.trim()
  const hasSupabaseVariables = Boolean(supabaseUrl && publishableKey)

  if (selectedMode !== 'demo' && selectedMode !== 'supabase') {
    return { hasSupabaseVariables, error: 'Define VITE_DATA_MODE como demo o supabase.' }
  }
  if (selectedMode === 'demo') return { mode: selectedMode, hasSupabaseVariables }
  if (!supabaseUrl || !publishableKey) {
    return { mode: selectedMode, hasSupabaseVariables, error: 'El modo Supabase requiere VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY.' }
  }
  if (!validUrl(supabaseUrl)) {
    return { mode: selectedMode, hasSupabaseVariables, error: 'VITE_SUPABASE_URL no es una URL válida de Supabase.' }
  }
  if (!publishableKey.startsWith('sb_publishable_')) {
    return { mode: selectedMode, hasSupabaseVariables, error: 'VITE_SUPABASE_PUBLISHABLE_KEY debe ser una clave publicable.' }
  }
  return { mode: selectedMode, hasSupabaseVariables, supabaseConfig: { url: supabaseUrl, key: publishableKey } }
}
