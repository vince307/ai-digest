// Risk: plan-usage-meter PU-E1/PU-E2 (no test-plan.md id; plan Phase 5). A call's rate-limit windows reach the owner's
// dashboard card, and a root with no reading shows both plan tiles as unknown. Pattern: usage.spec.ts.
// Own project `plan-reading` (between `setup` and `chromium`): every fake chat turn writes a reading, so „no reading”
// holds only before item-chat runs. Serial: PU-E1 must run before the turn of PU-E2.
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { clearChatPause } from "./support/chat-state";
import { SEED_ITEMS } from "./support/seed-constants";

test.describe.configure({ mode: "serial" });

// The item the chat specs use; a new thread each, which no thread-count assertion of theirs covers (full suite checks).
const ITEM = SEED_ITEMS.claimedThisYear;

const card = (page: Page) => page.getByRole("region", { name: "Zużycie Claude" });
const tile = (page: Page, window: "five_hour" | "seven_day") => card(page).locator(`[data-plan-window="${window}"]`);

test.beforeAll(async ({ request }) => {
  const res = await request.get("/api/health/ready");
  expect(await res.text(), "the E2E portal must run the scripted chat fake").toMatch(/^chat=fake( |$)/m);
  clearChatPause();
});

test("plan-usage-meter PU-E1: with no reading both plan tiles are unknown, never 0 %", async ({ page }) => {
  await page.goto("/");
  for (const window of ["five_hour", "seven_day"] as const) {
    await expect(tile(page, window)).toHaveAttribute("data-plan-freshness", "unknown");
    await expect(tile(page, window)).toHaveAttribute("data-plan-store", "none");
    await expect(tile(page, window)).toContainText("brak odczytu");
    await expect(tile(page, window)).not.toContainText("0 %");
  }
});

test("plan-usage-meter PU-E2: one chat turn puts a fresh 42 % / 17 % reading on the card", async ({ page }) => {
  await page.goto(`/items/${ITEM.id}`);
  const pane = page.getByRole("region", { name: "Rozmowa" });
  await pane.getByRole("button", { name: "Nowy wątek" }).click();
  await expect(pane.getByText("Ten wątek jest jeszcze pusty.")).toBeVisible();
  await pane.getByLabel("Twoje pytanie").fill(`E2E odczyt planu ${Date.now()}`);
  await pane.getByRole("button", { name: "Wyślij" }).click();
  await expect(pane.getByRole("status")).toHaveText("Odpowiedź gotowa.", { timeout: 20_000 });

  await page.goto("/");
  await expect(tile(page, "five_hour")).toHaveAttribute("data-plan-freshness", "fresh");
  await expect(tile(page, "five_hour")).toHaveAttribute("data-plan-store", "ok");
  await expect(tile(page, "five_hour")).toContainText(/42\s%/);
  await expect(tile(page, "five_hour")).toContainText(/odczyt sprzed/);
  await expect(tile(page, "seven_day")).toHaveAttribute("data-plan-freshness", "fresh");
  await expect(tile(page, "seven_day")).toContainText(/17\s%/);
  await expect(tile(page, "seven_day")).toContainText(/odczyt sprzed/);
});
