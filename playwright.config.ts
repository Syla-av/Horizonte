import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4173'

export default defineConfig({
  testDir: './e2e',
  testIgnore: 'supabase.spec.ts',
  use: { baseURL, channel: process.env.HORIZONTE_BROWSER_CHANNEL || undefined },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4173 --strictPort',
    env: { VITE_DATA_MODE: 'demo' },
    url: baseURL,
    reuseExistingServer: false,
  },
})
