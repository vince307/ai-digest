// Risks (S-04 portal-feedback-overview; no ids in test-plan.md, slice ids PF-E1…E4): FR-018 one message rule for the
// whole portal: only the latest action's result is shown, a success sits in the action toast for 5 s, a refusal stays
// inline in its card; and the overview lists only the sources that need attention (FR-017).
// Modelled on settings.spec.ts and run-and-source-status.spec.ts; role locators, state waits, `page.clock` for the 5 s
// expiry (plan-review F3: check at runFor(3000), then +2500, never a tight split around 5 s; impl-review widened 4000/1500). Every save writes the
// value the form already shows, so nothing needs restoring. Project `feedback` (after every other signed-in spec).
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { toast } from "./support/toast";
import { SEED_SOURCES } from "./support/seed-constants";

const filtersCard = (page: Page) => page.getByRole("region", { name: "Filtry" });
const poolCard = (page: Page) => page.getByRole("region", { name: "Pula czatu" });
const modelCard = (page: Page) => page.getByRole("region", { name: "Model" });

async function refuseFilters(page: Page) {
  const card = filtersCard(page);
  // The browser's own min/max would stop the submit; the refusal under test is the server's.
  await card.locator("form").evaluate((f: HTMLFormElement) => (f.noValidate = true));
  await card.getByLabel("Minimalna długość filmu (sekundy)").fill("99999");
  await card.getByRole("button", { name: "Zapisz filtry" }).click();
}

test("portal-feedback PF-E1: only the latest action's result is shown; a refusal stays in its card and a later save clears it", async ({
  page,
}) => {
  await page.goto("/settings");
  const minField = filtersCard(page).getByLabel("Minimalna długość filmu (sekundy)");
  await expect(minField).toBeEditable();

  await poolCard(page).getByRole("button", { name: "Zapisz pulę" }).click();
  await expect(toast(page)).toContainText("Zapisano pulę.");

  await refuseFilters(page);
  await expect(filtersCard(page).getByRole("status")).toContainText("Wartość poza dozwolonym zakresem.");
  // The refusal replaced the pool's result: one result at a time.
  await expect(toast(page)).toHaveText("");

  await modelCard(page).getByRole("button", { name: "Zapisz model" }).click();
  await expect(toast(page)).toContainText("Zapisano model.");
  await expect(filtersCard(page).getByRole("status")).toHaveText("");
});

test("portal-feedback PF-E2: a success leaves the toast after 5 s and the live region stays in the DOM", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/settings");
  await expect(filtersCard(page).getByLabel("Minimalna długość filmu (sekundy)")).toBeEditable();
  await filtersCard(page).getByRole("button", { name: "Zapisz filtry" }).click();
  await expect(toast(page)).toContainText("Zapisano filtry.");

  // The installed clock also runs in real time, so the settle-to-read time and expect's polling add to every runFor:
  // 3000 leaves about 2 s before the 5 s expiry, and 3000 + 2500 lies 0.5 s past it.
  await page.clock.runFor(3000);
  await expect(toast(page)).toContainText("Zapisano filtry.");

  await page.clock.runFor(2500);
  await expect(toast(page)).toHaveText("");
  await expect(toast(page)).toBeAttached();
});

test("portal-feedback PF-E3: a refusal is not on the timer and stays after 10 s", async ({ page }) => {
  await page.clock.install();
  await page.goto("/settings");
  await expect(filtersCard(page).getByLabel("Minimalna długość filmu (sekundy)")).toBeEditable();
  await refuseFilters(page);
  const status = filtersCard(page).getByRole("status");
  await expect(status).toContainText("Wartość poza dozwolonym zakresem.");

  await page.clock.runFor(10_000);
  await expect(status).toContainText("Wartość poza dozwolonym zakresem.");
});

test("portal-feedback PF-E4: the overview lists only the sources that need attention and links to the full list", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.getByRole("region", { name: "Źródła z problemem" });
  await expect(card.getByRole("listitem").filter({ hasText: SEED_SOURCES.failing })).toBeVisible();
  await expect(card.getByRole("listitem").filter({ hasText: "hollow.e2e.invalid" })).toBeVisible();
  await expect(card.getByRole("listitem").filter({ hasText: "fresh.e2e.invalid" })).toBeVisible();
  await expect(card.getByRole("listitem").filter({ hasText: SEED_SOURCES.steady })).toHaveCount(0);

  await card.getByRole("link", { name: "Wszystkie źródła" }).click();
  await expect(page).toHaveURL(/\/sources$/);
});
