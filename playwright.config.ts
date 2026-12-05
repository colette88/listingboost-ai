import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  timeout: 35000,
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:3122', reducedMotion: 'reduce' },
  webServer: { command: 'node scripts/test-server.mjs', url: 'http://127.0.0.1:3122', timeout: 30000 },
});
