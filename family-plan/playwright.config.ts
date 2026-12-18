import { defineConfig } from '@playwright/test'

// End to end tests run at phone size against the local backend with the fictional demo trip.
const chrome = process.env.CHROME_PATH
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    timezoneId: 'Europe/Paris',
    locale: 'en-GB',
    trace: 'retain-on-failure',
    launchOptions: chrome ? { executablePath: chrome, args: ['--no-sandbox'] } : { channel: 'chrome', args: ['--no-sandbox'] },
  },
  webServer: [
    { command: 'npx tsx server/dev-server.ts', port: 8787, reuseExistingServer: !process.env.CI, timeout: 30000 },
    { command: 'npx vite --port 5173 --strictPort --host 127.0.0.1', port: 5173, reuseExistingServer: !process.env.CI, timeout: 30000 },
    // The built app with its service worker, for the offline test.
    { command: 'npx vite build --mode e2e --outDir dist-e2e && npx vite preview --outDir dist-e2e --port 4173 --strictPort --host 127.0.0.1', port: 4173, reuseExistingServer: !process.env.CI, timeout: 90000 },
  ],
})
