const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
function validUrl(value: string) {
  try {
    const parsed = new URL(value)
    return !parsed.username && !parsed.password && !parsed.search && !parsed.hash
      && (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)))
  } catch { return false }
}

export const hasSupabaseConfiguration = Boolean(url || key)
export const supabaseConfig = url && key?.startsWith('sb_publishable_') && validUrl(url)
  ? { url, key } : undefined
