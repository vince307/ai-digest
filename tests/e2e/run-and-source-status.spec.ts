// Risk: dashboard-matches-engine — after login the dashboard shows the run results, the failing source and the
// waiting and digest counts that the engine's own stores give for the same database, within 1 s (PRD FR-002, US-01).
// test-plan.md covers phase 1 only, so the risk has no numeric id; the slug is the plan's (run-and-source-status P6).
// Modelled on seed.spec.ts: storageState login (project `setup`), role-based locators, state waits, read-only.
// Expected numbers come from tests/e2e/support/engine-expected.ts (the engine's stores through tsx, because Playwright
// cannot load `import.meta`); names and reasons come from support/seed-constants.ts. The anonymous side is in
// run-and-source-status.anon.spec.ts.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "./support/test";
import { SEED_APP_TAG, SEED_DAILY_REASON, SEED_FAILURE_REASON, SEED_SOURCES } from "./support/seed-constants";

interface Expected {
  watch: number;
  skim: number;
  skip: number;
  withoutVerdict: number;
  waitingVideos: number;
  waitingForSummary: number;
}

// The dashboard labels a blog by its host, not the whole feed URL.
const feedHost = (url: string) => new URL(url).host;

function engineExpected(): Expected {
  const dir = process.env.AI_DIGEST_E2E_DIR;
  expect(dir, "AI_DIGEST_E2E_DIR is set by playwright.config.ts").toBeTruthy();
  const out = execFileSync("pnpm", ["exec", "tsx", "tests/e2e/support/engine-expected.ts", join(dir!, "root")], {
    encoding: "utf8",
  });
  return JSON.parse(out.trim().split("\n").pop()!) as Expected;
}

test("dashboard-matches-engine: run results and source states come from the engine's records, quickly", async ({
  page,
}) => {
  await page.goto("/");
  const runs = page.getByRole("status", { name: "Ostatnie przebiegi" });
  await expect(runs).toBeVisible();

  const daily = runs.getByRole("listitem").filter({ hasText: "Dzienny" });
  await expect(daily).toContainText("Błąd");
  await expect(daily).toContainText(SEED_DAILY_REASON);
  // The run carries the image it ran on (audit-fixes-batch PL-3, narrowed): the short tag of the record.
  await expect(daily).toContainText(SEED_APP_TAG.slice(0, 7));
  await expect(runs.getByRole("listitem").filter({ hasText: "Piątkowy" })).toContainText("Zakończono");
  await expect(runs.getByRole("listitem").filter({ hasText: "Kontrola" })).toContainText("Błąd");

  const sources = page.getByRole("region", { name: "Źródła z problemem" });
  // Only sources with a problem are listed: the healthy one is absent, the link leads to the full list.
  await expect(sources.getByRole("listitem").filter({ hasText: SEED_SOURCES.steady })).toHaveCount(0);
  await expect(sources.getByRole("link", { name: "Wszystkie źródła" })).toHaveAttribute("href", "/sources");
  const failing = sources.getByRole("listitem").filter({ hasText: SEED_SOURCES.failing });
  await expect(failing).toContainText("Błąd");
  await expect(failing).toContainText(SEED_FAILURE_REASON);
  await expect(sources.getByRole("listitem").filter({ hasText: feedHost(SEED_SOURCES.empty) })).toContainText(
    "Brak wpisów",
  );
  await expect(sources.getByRole("listitem").filter({ hasText: feedHost(SEED_SOURCES.never) })).toContainText(
    "Jeszcze nie sprawdzono",
  );

  const responseEnd = await page.evaluate(
    () => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming).responseEnd,
  );
  expect(responseEnd).toBeLessThan(1000);
});

test("dashboard-matches-engine: waiting and digest counts equal what the engine's stores give for the same database", async ({
  page,
}) => {
  const e = engineExpected();
  // Guard against a vacuous comparison: the seed must put something in every queue the page names.
  expect(e.waitingVideos).toBeGreaterThan(0);
  expect(e.waitingForSummary).toBeGreaterThan(0);

  await page.goto("/");
  const main = page.getByRole("main");
  const total = e.watch + e.skim + e.skip + e.withoutVerdict;
  await expect(main).toContainText(
    `${total} nowych / ${e.watch} warto obejrzeć / ${e.skim} przejrzeć / ${e.skip} pomiń / ${e.withoutVerdict} bez werdyktu`,
  );
  await expect(main).toContainText(`${e.waitingVideos} czeka na transkrypt`);
  await expect(main).toContainText(`${e.waitingForSummary} czeka na streszczenie`);
});

test("usage-metering: the dashboard has the „Zużycie Claude” card with the not-a-bill note and the no-model sentence", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("region", { name: "Zużycie Claude" });
  await expect(card).toBeVisible();
  await expect(card).toContainText("nie rachunek");
  await expect(card).toContainText("nie wywołują modelu");
});

test("dashboard-matches-engine (#1): a stopped run record is marked stale", async ({ page }) => {
  // The seed ends the Piątkowy run 9 days ago (limit 8 days); Dzienny and Kontrola ended hours or minutes ago.
  await page.goto("/");
  const runs = page.getByRole("status", { name: "Ostatnie przebiegi" });
  await expect(runs).toBeVisible();
  const stale = "Brak nowszego przebiegu";
  await expect(runs.getByRole("listitem").filter({ hasText: "Piątkowy" })).toContainText(stale);
  await expect(runs.getByRole("listitem").filter({ hasText: "Dzienny" })).not.toContainText(stale);
  await expect(runs.getByRole("listitem").filter({ hasText: "Kontrola" })).not.toContainText(stale);
});
