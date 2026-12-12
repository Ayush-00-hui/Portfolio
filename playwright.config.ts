import { defineConfig, devices } from '@playwright/test';

const isPreview = process.env.PW_PREVIEW === '1';
const port = isPreview ? 4173 : 5173;
const baseURL = process.env.PW_BASE_URL || `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: {
    timeout: 12_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'docs/swarm-review/release-v2/playwright-report' }],
  ],
  outputDir: 'docs/swarm-review/release-v2/test-artifacts',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'on',
    viewport: { width: 1440, height: 900 },
    launchOptions: {
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
      ],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: process.env.PW_NO_WEBSERVER === '1'
    ? undefined
    : {
        command: isPreview
          ? 'npm run preview -- --port 4173 --host 127.0.0.1 --strictPort'
          : 'npm run dev -- --port 5173 --host 127.0.0.1 --strictPort',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
      },
});
