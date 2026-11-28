import { describe, expect, it } from 'vitest'
import { resolveDataConfiguration } from './data-mode'

describe('data mode selection', () => {
  it('requires an explicit mode instead of silently enabling the demo', () => {
    expect(resolveDataConfiguration(undefined, undefined, undefined).error).toMatch(/VITE_DATA_MODE/)
  })

  it('refuses Supabase mode when required settings are missing', () => {
    const config = resolveDataConfiguration('supabase', undefined, undefined)
    expect(config.mode).toBe('supabase')
    expect(config.supabaseConfig).toBeUndefined()
    expect(config.error).toMatch(/requiere/)
  })

  it('keeps demo mode independent of configured Supabase credentials', () => {
    const config = resolveDataConfiguration('demo', 'https://example.supabase.co', 'sb_publishable_test')
    expect(config.mode).toBe('demo')
    expect(config.supabaseConfig).toBeUndefined()
    expect(config.error).toBeUndefined()
  })

  it('accepts a valid Supabase configuration without exposing values in errors', () => {
    const config = resolveDataConfiguration('supabase', 'https://example.supabase.co', 'sb_publishable_test')
    expect(config.supabaseConfig).toEqual({ url: 'https://example.supabase.co', key: 'sb_publishable_test' })
    expect(config.error).toBeUndefined()
  })
})
