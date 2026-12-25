import { defineConfig } from '@playwright/test';

/** Set WEB_PORT to run the tests while `next dev` is using 3000. */
const port = process.env.WEB_PORT ?? '3000', web = `http://localhost:${port}`;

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
  use: {
    baseURL: web, channel: 'chrome', trace: 'retain-on-failure',
    // NO_GPU=1 draws 3D on the processor, as CI does.
    launchOptions: { args: process.env.NO_GPU ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [] },
  },
  webServer: [
    { command: `node e2e/serve.mjs ../out ${port}`, url: web },
    { command: 'node e2e/serve.mjs ../../mobile/dist/web 8081', url: 'http://localhost:8081' },
    { command: `pnpm --filter @aquaecho/api dev --var ALLOWED_ORIGINS:${web},http://localhost:8081`, url: 'http://127.0.0.1:8787/health' },
  ],
});
