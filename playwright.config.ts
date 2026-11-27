import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  reporter: [['list']],
  timeout: 45_000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
  },
  ...(process.env.RESERVE_SKIP_WEBSERVER === '1'
    ? {}
    : {
        webServer: {
          command: 'node ../../node_modules/next/dist/bin/next start -p 3100 -H 127.0.0.1',
          cwd: './apps/web',
          port: 3100,
          reuseExistingServer: false,
          timeout: 60_000,
          env: {
            RESERVE_DB_PATH: './data/e2e-reserve.db',
            RESERVE_LIVE_NETWORK: 'false',
            AI_PROVIDER: 'none',
          },
        },
      }),
  projects: [
    {
      name: 'e2e',
      grep: /@e2e/,
    },
    {
      name: 'a11y',
      grep: /@a11y/,
    },
    {
      name: 'responsive',
      grep: /@responsive/,
    },
  ],
});
