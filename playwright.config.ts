import { defineConfig, devices } from "@playwright/test";

// No env file is loaded: the portal needs no secret before S-01, and `.env` holds the engine's real keys.
// 3102 is the E2E port from the autonomous-run profile (3000 and 4321 are the maintainer's, 3100 the gate,
// 3101 the visual gate). E2E_PORT overrides it when that port is taken on this machine.
const PORT = Number(process.env.E2E_PORT ?? 3102);
// `scripts/portal-local.sh serve` binds the standalone server to 127.0.0.1 only.
const baseURL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  // Never open the report server: agents run the suite unattended and an open report blocks the shell.
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  // auth: none until S-01 adds the login flow (then a `setup` project and storageState come here).
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Production-like: the Next.js standalone build served the way the image serves it.
    command: `pnpm build && scripts/portal-local.sh serve ${PORT}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
