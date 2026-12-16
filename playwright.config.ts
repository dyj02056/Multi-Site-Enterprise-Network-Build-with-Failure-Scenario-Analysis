import { defineConfig } from '@playwright/test';

// Local run without downloading browsers (uses installed Edge/Chrome):
//   PowerShell: $env:PW_CHANNEL='msedge'; npx playwright test
//   bash:       PW_CHANNEL=msedge npx playwright test
// CI/Codespaces: leave PW_CHANNEL unset and `npx playwright install chromium`.
// If port 3000 is busy, set E2E_PORT (e.g. E2E_PORT=3100).
const port = Number(process.env.E2E_PORT ?? 3000);
const baseURL = `http://localhost:${port}`;

export default defineConfig({
  testDir: 'e2e',
  webServer: {
    command: `npm run build && npm run start -- -p ${port}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
  use: { baseURL, channel: process.env.PW_CHANNEL || undefined },
});
