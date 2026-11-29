import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests for the production build (PWA, offline).
 *
 * - Locally: builds the app and serves it with `vite preview`. Point it at a
 *   running API with E2E_API_URL (default http://localhost:8000/api/v1); the
 *   API must allow the preview origin in CORS_ORIGINS.
 * - Deployed: `BASE_URL=https://your-app.example pnpm test:e2e` runs the same
 *   tests against the live site and starts nothing locally.
 */
const PORT = 4173
const deployed = Boolean(process.env.BASE_URL)

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1, // the specs share one API and database
  reporter: [['list']],
  use: {
    baseURL: process.env.BASE_URL ?? `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: deployed
    ? undefined
    : {
        command: `pnpm build && pnpm preview --port ${PORT} --strictPort`,
        port: PORT,
        reuseExistingServer: false,
        timeout: 120_000,
        env: {
          VITE_API_URL:
            process.env.E2E_API_URL ?? 'http://localhost:8000/api/v1',
        },
      },
})
