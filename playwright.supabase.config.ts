import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4174'

export default defineConfig({
  testDir: './e2e',
  testMatch: 'supabase.spec.ts',
  outputDir: 'test-results-supabase',
  timeout: 45_000,
  use: { baseURL, channel: process.env.HORIZONTE_BROWSER_CHANNEL || undefined },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4174 --strictPort',
    env: {
      VITE_DATA_MODE: 'supabase',
      VITE_SUPABASE_URL: 'https://supabase.horizonte.example',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_pruebas_horizonte',
    },
    url: baseURL,
    reuseExistingServer: false,
  },
})
