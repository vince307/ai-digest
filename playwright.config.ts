import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// No env file is loaded by Playwright, but the standalone server reads the repo `.env` (real keys): so the portal
// entry below sets every mail and portal variable explicitly, pointing at the test-only SMTP sink.
// 3102 is the E2E port from the autonomous-run profile (3000 and 4321 are the maintainer's, 3100 the gate,
// 3101 the visual gate). E2E_PORT overrides it when that port is taken on this machine.
const PORT = Number(process.env.E2E_PORT ?? 3102);
// `scripts/portal-local.sh serve` binds the standalone server to 127.0.0.1 only.
const baseURL = `http://127.0.0.1:${PORT}`;
const SINK_PORT = PORT + 1;
// Profile § 3: the maintainer's ports are never used, also not through E2E_PORT.
for (const p of [PORT, SINK_PORT]) {
  if (p === 3000 || p === 4321) throw new Error(`playwright.config: port ${p} is protected`);
}
// One run directory (database root and mailbox); workers and webServer processes inherit it through the env.
process.env.AI_DIGEST_E2E_DIR ??= mkdtempSync(join(tmpdir(), "ai-digest-e2e-"));
const RUN_DIR = process.env.AI_DIGEST_E2E_DIR;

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
  projects: [
    // Seeds the engine root (through engine code, under $AI_DIGEST_E2E_DIR) before `setup` logs in to the dashboard.
    { name: "engine-seed", testMatch: /engine\.seed\.ts/ },
    { name: "setup", testMatch: /.*\.setup\.ts/, dependencies: ["engine-seed"] },
    // The plan reading (plan-usage-meter): „no reading” holds only before any fake chat turn, and item-chat.spec.ts in
    // `chromium` makes one, so the spec runs between `setup` and `chromium`. No `webServer` field.
    {
      name: "plan-reading",
      testMatch: /plan-reading\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    {
      name: "chromium",
      testIgnore: /.*\.anon\.spec\.ts|team-summary-share\.spec\.ts|settings\.spec\.ts|usage\.spec\.ts|manual-run\.spec\.ts|plan-reading\.spec\.ts|guest-access\.spec\.ts|demo-readonly\.spec\.ts|demo-sample\.spec\.ts|portal-feedback\.spec\.ts|item-chat-below\.spec\.ts|subscribers\.spec\.ts/,
      dependencies: ["plan-reading"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    // The long fake answer (item-chat-below) holds the process-wide chat slot ~6 s: it runs alone after `chromium`,
    // before `share`, never beside another chat spec. No `webServer` field.
    {
      name: "chat-below",
      testMatch: /item-chat-below\.spec\.ts/,
      dependencies: ["chromium"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    // The team note generates through the chat's single-flight slot and the chat-wide pause/budget/run-active state that
    // item-chat.spec.ts mutates: it runs only after every other signed-in spec, never beside them.
    {
      name: "share",
      testMatch: /team-summary-share\.spec\.ts/,
      dependencies: ["chat-below"],
      use: {
        ...devices["Desktop Chrome"],
        storageState: "playwright/.auth/owner.json",
        permissions: ["clipboard-read", "clipboard-write"],
      },
    },
    // The settings page writes data/sources.yaml (portal-sources asserts it absent until its own removal) and previews
    // through the chat's slot, pause and budget: it runs last, after `share`, never beside another signed-in spec.
    {
      name: "settings",
      testMatch: /settings\.spec\.ts/,
      dependencies: ["share"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    // The token pools (usage metering): the spec lowers the day pool through /settings and a lowered pool would refuse
    // any other spec's turn, so it runs after `settings`, never beside another signed-in spec. No `webServer` field.
    {
      name: "usage",
      testMatch: /usage\.spec\.ts/,
      dependencies: ["settings"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    // The manual-run spool and the `run-active` marker are shared by the root and every signed-in spec (item-chat writes the
    // marker, which disables the manual buttons): the spec owns both and runs after `usage`, never beside another one.
    {
      name: "manual",
      testMatch: /manual-run\.spec\.ts/,
      dependencies: ["usage"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    // Guest access (guest-access): the spec invites, activates, disables and removes a guest in the shared `guests.db` and
    // reads the sink's mail by `To:`; it runs after `manual`, never beside another signed-in spec. No `webServer` field.
    {
      name: "guests",
      testMatch: /guest-access\.spec\.ts/,
      dependencies: ["manual"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    // Demo read-only views and refusals (demo-account): the spec plants a stored recipient, a prompt body and a guest, logs one
    // demo visitor in through the door and removes the contact at the end, so it runs after `guests`, before `feedback`
    // (which saves /settings forms), never beside another signed-in spec. No `webServer` field.
    {
      name: "demo",
      testMatch: /demo-readonly\.spec\.ts/,
      dependencies: ["guests"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    // The action-message rule (portal-feedback-overview): the spec saves /settings forms (filters, pool, model) with their own
    // current values and runs after `guests`, never beside another signed-in spec. No `webServer` field.
    {
      name: "feedback",
      testMatch: /portal-feedback\.spec\.ts/,
      dependencies: ["demo"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    // Newsletter subscribers (newsletter-signup): the spec signs up, confirms and removes one subscriber in the shared
    // `newsletter.db` and reads /settings counts, so it runs after `feedback` and `anon` (whose public flow also writes
    // the store), never beside another signed-in spec. No `webServer` field.
    {
      name: "subscribers",
      testMatch: /subscribers\.spec\.ts/,
      dependencies: ["feedback", "anon"],
      use: { ...devices["Desktop Chrome"], storageState: "playwright/.auth/owner.json" },
    },
    // Newsletter delivery (newsletter-delivery): the spec mails the list and ends a subscription through the shared sink
    // and `newsletter.db`, while other anon specs count mails (tester-request) or subscribers, so it runs alone after
    // them. No `webServer` field.
    {
      name: "list-delivery",
      testMatch: /newsletter-delivery\.anon\.spec\.ts/,
      dependencies: ["subscribers"],
      use: { ...devices["Desktop Chrome"] },
    },
    // The demo sample (demo-account): the spec builds and sends an edition in the shared engine root (`editions.db`) and counts
    // sink mail, so it runs alone after every other spec. No `webServer` field.
    {
      name: "demo-sample",
      testMatch: /demo-sample\.spec\.ts/,
      dependencies: ["list-delivery", "subscribers", "anon"],
      use: { ...devices["Desktop Chrome"] },
    },
    // Unauthenticated specs (`*.anon.spec.ts`); after `setup` so their link requests never overlap its own.
    {
      name: "anon",
      testMatch: /.*\.anon\.spec\.ts/,
      testIgnore: /newsletter-delivery\.anon\.spec\.ts/,
      dependencies: ["setup"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      // Test-only SMTP sink: writes each mail to $AI_DIGEST_E2E_DIR/mail.
      command: `pnpm exec tsx tests/e2e/support/smtp-sink.ts ${SINK_PORT}`,
      port: SINK_PORT,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      // Production-like: the Next.js standalone build served the way the image serves it.
      command: `pnpm build && scripts/portal-local.sh serve ${PORT}`,
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        AI_DIGEST_ROOT: join(RUN_DIR, "root"),
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: String(SINK_PORT),
        SMTP_USER: "e2e-user",
        SMTP_PASS: "e2e-pass",
        MAIL_FROM: "portal@e2e.invalid",
        MAIL_TO: "unused@e2e.invalid",
        PORTAL_LOGIN_EMAIL: "owner@e2e.invalid",
        PORTAL_PUBLIC_URL: baseURL,
        // The public demo door is open for E2E (the product ships it closed: unset means closed).
        PORTAL_DEMO: "1",
        // The chat's scripted `query` (test only): accepted solely with both names and an engine root inside the run dir.
        AI_DIGEST_CHAT_FAKE: "1",
        AI_DIGEST_E2E_DIR: RUN_DIR,
        // The crash probe (test only): inert unless this, the dir above and a root inside it all hold.
        AI_DIGEST_E2E_CRASH: "1",
        // The sink presents Node's self-signed certificate; E2E env only, never a product setting.
        NODE_TLS_REJECT_UNAUTHORIZED: "0",
      },
    },
  ],
});
