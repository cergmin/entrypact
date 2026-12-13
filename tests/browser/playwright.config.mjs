import { defineConfig } from '@playwright/test';

const baseURL = 'http://localhost:4321';
export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/browser',
  snapshotPathTemplate: '{testDir}/../screenshots/{arg}{ext}',
  updateSnapshots: 'none',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL,
    browserName: 'chromium',
    viewport: { width: 1280, height: 840 },
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
  },
  expect: {
    toHaveScreenshot: { animations: 'disabled', fullPage: true, threshold: 0.1, maxDiffPixelRatio: 0.0005 },
  },
  webServer: [{
    command: 'node dist/backend/server.mjs',
    cwd: '/suite',
    url: baseURL + '/api/ready',
    timeout: 30000,
  }, ...['4323', '4324'].map(port => ({
    command: 'node tests/browser/open.mjs',
    env: { PORT: port },
    cwd: '/suite',
    url: 'http://localhost:' + port + '/api/ready',
    timeout: 30000,
  }))],
});
