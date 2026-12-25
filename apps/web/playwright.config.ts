import { defineConfig } from '@playwright/test';

export default defineConfig({
  projects: [
    { name: 'web', testDir: 'e2e' },
    { name: 'mobile', testDir: '../mobile/e2e' },
  ],
  fullyParallel: true,
  workers: 3,
  timeout: 40_000,
  expect: { timeout: 8_000 },
  reporter: 'list',
  use: { baseURL: 'http://localhost:3000', channel: 'chrome', trace: 'retain-on-failure' },
  webServer: [
    { command: 'node e2e/serve.mjs', url: 'http://localhost:3000' },
    { command: 'node e2e/serve.mjs ../../mobile/dist/web 8081', url: 'http://localhost:8081' },
    { command: 'pnpm --filter @aquaecho/api dev', url: 'http://127.0.0.1:8787/health' },
  ],
});
