// Risk: items-list-matches-engine (P3 slice; the full spec set lands in phase 6) — after login the list shows the
// seeded items in week groups, labelled by the handle from the engine's channel cache, with every row variant.
import { expect, test } from "@playwright/test";
import { SEED_ITEMS, SEED_SOURCES } from "./support/seed-constants";

test("items-list: after login the list shows week groups and every row variant from the engine's own data", async ({
  page,
}) => {
  await page.goto("/items");
  await expect(page.getByRole("heading", { level: 1, name: "Materiały" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Główna nawigacja" });
  await expect(nav.getByRole("link", { name: "Materiały" })).toHaveAttribute("aria-current", "page");

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 2, name: "Jeszcze nie w digeście" })).toBeVisible();
  await expect(main.getByRole("heading", { level: 2, name: /^Tydzień \d+ · \d{4}$/ }).first()).toBeVisible();

  const claimed = main.getByRole("article").filter({ hasText: SEED_ITEMS.claimedThisYear.title });
  await expect(
    claimed.getByRole("link", { name: SEED_ITEMS.claimedThisYear.title, exact: true }).first(),
  ).toHaveAttribute("href", `/items/${SEED_ITEMS.claimedThisYear.id}`);
  // The channel id is shown as the handle the cache maps it to.
  await expect(claimed).toContainText(SEED_SOURCES.steady);
  await expect(claimed).toContainText("Warto obejrzeć");
  await expect(claimed).toContainText(SEED_ITEMS.diacriticsTldr);
  await expect(claimed).toContainText(SEED_ITEMS.tagA);

  await expect(main.getByRole("article").filter({ hasText: SEED_ITEMS.postPartial.title })).toContainText(
    "tylko fragment wpisu",
  );
  await expect(main.getByRole("article").filter({ hasText: SEED_ITEMS.exhausted.title })).toContainText(
    "Nie udało się podsumować — brak werdyktu",
  );
  await expect(main.getByRole("article").filter({ hasText: SEED_ITEMS.noCaptionsOld.title })).toContainText(
    "Bez transkryptu — brak werdyktu",
  );
  await expect(main.getByRole("article").filter({ hasText: "e2eVidTrWait" })).toContainText(
    "W kolejce — transkrypt lub podsumowanie w toku",
  );
  // A channel missing from the cache keeps its raw id.
  await expect(main.getByRole("article").filter({ hasText: SEED_ITEMS.gone.title })).toContainText("UCe2egone");
});
