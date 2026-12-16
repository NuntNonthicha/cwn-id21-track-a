import { defineConfig } from '@playwright/test';

const OUT = process.env.E2E_OUT || 'out';

/** One shared database → fully serial, 1 worker, every test starts with RESET. Every test records one video (gif.mjs → GIF). */
export default defineConfig({
  testDir: './specs',
  outputDir: `${OUT}/test-results`,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 300_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: `${OUT}/results.json` }],
    ['html', { outputFolder: `${OUT}/playwright-report`, open: 'never' }],
  ],
  use: {
    baseURL: process.env.BASE_URL || 'http://127.0.0.1:3430',
    viewport: { width: 1280, height: 800 },
    video: { mode: 'on', size: { width: 1280, height: 800 } },
    trace: 'retain-on-failure',
    screenshot: 'off',
  },
});
