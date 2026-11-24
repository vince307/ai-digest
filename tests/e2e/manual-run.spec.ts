// Risk: manual-run-state-visible (named in the plan of S-08; test-plan.md has no portal risk yet) — a click on „Pobierz
// teraz” / „Zbuduj digest teraz” writes exactly one request of the right kind; the dashboard follows the state the root
// writes (queued, running, every terminal outcome and refusal reason), survives a reload and never offers a second run
// while one is pending or running or a scheduled run holds the lock. Modelled on seed.spec.ts.
// The root side is the fake pickup of support/manual-pickup.ts (the wrapper's grammar from deploy/manual-fixtures.ts), not a
// product path. Runs only in project `manual`, after every other signed-in project: it owns the spool and, in the last
// test, the `run-active` marker that would disable the buttons of any spec running beside it (item-chat writes it too).
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { REASON_COPY, REQUEST_REFUSAL_COPY } from "../../src/app/dashboard/manual-copy";
import { logEndLine, logStartLine, STATE_FIXTURES } from "../../deploy/manual-fixtures";
import { clearRunActive, pickup, pickupRunning, resetSpool, settleRun, writeRunActive } from "./support/manual-pickup";

test.describe.configure({ mode: "serial" });

const E2E_DIR = process.env.AI_DIGEST_E2E_DIR ?? "";
const SPOOL = join(E2E_DIR, "manual");
const ROOT = join(E2E_DIR, "root");
const LOG = ["fetch: 3 channels ok", "summary: 2 new"];

const fetchButton = (page: Page) => page.getByRole("button", { name: "Pobierz teraz" });
const buildButton = (page: Page) => page.getByRole("button", { name: "Zbuduj digest teraz" });
const statusLine = (page: Page) => page.getByRole("status", { name: "Ręczny przebieg" });
const requests = () => readdirSync(join(SPOOL, "requests"));

test.beforeAll(() => {
  expect(E2E_DIR, "AI_DIGEST_E2E_DIR is set by playwright.config.ts").not.toBe("");
});

test.beforeEach(async ({ page }) => {
  resetSpool(SPOOL);
  clearRunActive(ROOT);
  await page.goto("/");
  await expect(statusLine(page)).toBeVisible();
});

test.afterAll(() => {
  resetSpool(SPOOL);
  clearRunActive(ROOT);
});

test("manual-run-state-visible: a fetch click writes one request, then queued, running and done follow the root's state", async ({
  page,
}) => {
  // A second tab loaded while idle: its buttons are still enabled when the first tab's request is already queued.
  const other = await page.context().newPage();
  await other.goto("/");
  await expect(fetchButton(other)).toBeEnabled();

  await expect(fetchButton(page)).toBeEnabled();
  await fetchButton(page).click();

  // Exactly one request of the right kind; no second run is offered while it waits.
  await expect(statusLine(page)).toHaveText("Czeka na serwer");
  await expect(fetchButton(page)).toBeDisabled();
  await expect(buildButton(page)).toBeDisabled();
  expect(requests()).toHaveLength(1);
  expect(requests()[0]).toMatch(/^fetch\.\d{10}-[0-9a-f]{32}$/);

  // The stale tab clicks anyway: the server refuses, still one request on disk.
  await fetchButton(other).click();
  await expect(other.getByText(REQUEST_REFUSAL_COPY.busy)).toBeVisible();
  expect(requests()).toHaveLength(1);
  await other.close();

  // The root picks it up: the page follows by itself, with the log open.
  const run = pickupRunning(SPOOL);
  expect(run).not.toBeNull();
  await expect(statusLine(page)).toHaveText("W toku", { timeout: 10_000 });
  const details = page.locator("details", { hasText: "Dziennik przebiegu" });
  await expect(details).toHaveAttribute("open", "");
  await expect(details).toContainText(logStartLine("fetch", run!.id));
  await expect(fetchButton(page)).toBeDisabled();

  // The run ends (no reload in between: the page itself keeps following until the terminal state): the page moves to the outcome, shows the log lines and offers a new run.
  settleRun(SPOOL, run!, "done", LOG);
  await expect(statusLine(page)).toHaveText(/^Zakończono · /, { timeout: 10_000 });
  await expect(page.locator("details", { hasText: "Dziennik przebiegu" })).toContainText(LOG[0]!);
  await expect(page.locator("details", { hasText: "Dziennik przebiegu" })).toContainText(logEndLine("fetch", run!.id, 0));
  await expect(fetchButton(page)).toBeEnabled();
  await expect(buildButton(page)).toBeEnabled();
});

test("manual-run-state-visible: a reload during a running fetch shows it running again with the log open", async ({ page }) => {
  await fetchButton(page).click();
  await expect(statusLine(page)).toHaveText("Czeka na serwer");
  const run = pickupRunning(SPOOL);
  await page.reload();
  await expect(statusLine(page)).toHaveText("W toku");
  await expect(page.locator("details", { hasText: "Dziennik przebiegu" })).toHaveAttribute("open", "");
  await expect(page.locator("details")).toContainText(logStartLine("fetch", run!.id));
  await expect(fetchButton(page)).toBeDisabled();
  await expect(buildButton(page)).toBeDisabled();
});

test("manual-run-state-visible: a build click writes a build-digest request and a partial run reads „Częściowo” with its log", async ({
  page,
}) => {
  await buildButton(page).click();
  await expect(statusLine(page)).toHaveText("Czeka na serwer");
  expect(requests()).toHaveLength(1);
  expect(requests()[0]).toMatch(/^build-digest\.\d{10}-[0-9a-f]{32}$/);

  const id = pickup(SPOOL, { outcome: "partial", log: ["build-digest: 1 summary invalid"] });
  await expect(statusLine(page)).toHaveText(/^Częściowo · /, { timeout: 10_000 });
  await expect(page.getByText("Zobacz dziennik")).toBeVisible();
  await expect(page.locator("details")).toContainText("build-digest: 1 summary invalid");
  await expect(page.locator("details")).toContainText(logEndLine("build-digest", id!, 1));
});

test("manual-run-state-visible: a failed run reads „Błąd” and keeps its log", async ({ page }) => {
  await fetchButton(page).click();
  await expect(statusLine(page)).toHaveText("Czeka na serwer");
  pickup(SPOOL, { outcome: "failed", log: ["fetch: youtube api quota"] });
  await expect(statusLine(page)).toHaveText(/^Błąd · /, { timeout: 10_000 });
  await expect(page.locator("details")).toContainText("fetch: youtube api quota");
});

const REFUSALS = STATE_FIXTURES.filter((f) => f.state === "refused").map((f) => f.input.reason!);

test("manual-run-state-visible: every refusal reason the root can give shows its own copy", async ({ page }) => {
  expect(REFUSALS.length).toBeGreaterThan(0);
  for (const reason of REFUSALS) {
    resetSpool(SPOOL);
    await page.reload();
    await expect(fetchButton(page)).toBeEnabled();
    await fetchButton(page).click();
    await expect(statusLine(page)).toHaveText("Czeka na serwer");
    pickup(SPOOL, { outcome: "refused", reason });
    await expect(statusLine(page)).toHaveText(`Odmówiono: ${REASON_COPY[reason]}`, { timeout: 10_000 });
    await expect(fetchButton(page)).toBeEnabled();
  }
});

test("manual-run-state-visible: a request nobody picks up in time reads „Serwer nie podjął żądania.” and does not block a second one", async ({
  page,
}) => {
  const old = Math.floor(Date.now() / 1000) - 600;
  writeFileSync(join(SPOOL, "requests", `fetch.${old}-${"a".repeat(32)}`), "");
  await page.reload();
  await expect(statusLine(page)).toHaveText("Serwer nie podjął żądania.");
  await expect(fetchButton(page)).toBeEnabled();
  await expect(buildButton(page)).toBeEnabled();
  expect(requests()).toHaveLength(1);
});

// Risk: manual-run-way-out (OB-189) — an unserved request must never leave the owner stuck: a second click is accepted
// after the 60 s bound and the (fake) pickup serves the newest request, dropping the orphan.
test("manual-run-way-out (OB-189): an orphaned request does not block; a second click is served newest-first", async ({
  page,
}) => {
  const old = Math.floor(Date.now() / 1000) - 600;
  const orphan = `fetch.${old}-${"a".repeat(32)}`;
  writeFileSync(join(SPOOL, "requests", orphan), "");
  await page.reload();
  await expect(statusLine(page)).toHaveText("Serwer nie podjął żądania.");
  await expect(fetchButton(page)).toBeEnabled();

  await fetchButton(page).click();
  await expect(statusLine(page)).toHaveText("Czeka na serwer");
  expect(requests()).toHaveLength(2);

  const picked = pickup(SPOOL, { outcome: "done" });
  expect(picked).not.toBeNull();
  expect(picked).not.toBe(orphan.slice(orphan.indexOf(".") + 1));
  await expect(statusLine(page)).toHaveText(/^Zakończono · /, { timeout: 10_000 });
  expect(requests()).not.toContain(orphan);
  await expect(fetchButton(page)).toBeEnabled();
  await expect(buildButton(page)).toBeEnabled();
});

// Last: the marker disables the buttons of every other spec in the shared root; the hooks clear it.
test("manual-run-state-visible: a fresh scheduled run disables both buttons and names itself", async ({ page }) => {
  writeRunActive(ROOT, "daily", Math.floor(Date.now() / 1000) - 120);
  await page.reload();
  await expect(page.getByText(/^Trwa: Dzienny od /)).toBeVisible();
  // The section itself says why both buttons are off (visual gate 2026-11-17).
  await expect(page.getByText(REQUEST_REFUSAL_COPY.scheduled)).toBeVisible();
  await expect(fetchButton(page)).toBeDisabled();
  await expect(buildButton(page)).toBeDisabled();
  expect(requests()).toHaveLength(0);
});

// Risk: portal-error-alarms (OB-239 poll report once). The dashboard polls every 2 s while a run is pending; a server that
// keeps failing must reach the journal as ONE `kind=poll reason=http_502` report per page load, not one per tick. The first
// two ticks answer 502, the later ones drop the connection: a second, DIFFERENT word (`network`) is only held back by the
// poll reporter's own once-per-load flag (identical words are also deduped by `reportClientError`, which would hide it).
// The poll is fulfilled on the network layer; the request file the click writes is cleaned by the spec's resetSpool hooks.
test("portal-error-alarms: a failing manual-run poll reports poll http_502 once", async ({ page }) => {
  let polls = 0;
  await page.route("**/api/manual-run", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    polls += 1;
    return polls <= 2 ? route.fulfill({ status: 502, body: "bad gateway" }) : route.abort("connectionfailed");
  });
  const reports: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/client-error" && r.method() === "POST") reports.push(r.postData() ?? "");
  });
  await fetchButton(page).click();
  await expect(statusLine(page)).toHaveText("Czeka na serwer");
  // Several ticks have failed (the click's own poll plus the 2 s interval), so a per-tick report would already show.
  await expect.poll(() => polls, { timeout: 15_000 }).toBeGreaterThanOrEqual(4);
  await expect.poll(() => reports.length).toBeGreaterThanOrEqual(1);
  expect(reports).toHaveLength(1);
  expect(JSON.parse(reports[0]!)).toMatchObject({ kind: "poll", reason: "http_502" });
});
