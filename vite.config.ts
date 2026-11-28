import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const buildId = env.VITE_BUILD_ID?.trim()
    || process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12)
    || process.env.GITHUB_SHA?.slice(0, 12)
    || `local-${Date.now()}`

  return {
    define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(buildId) },
  }
})
