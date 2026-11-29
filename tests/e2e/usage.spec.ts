// Risk: usage-metering token pools (no id in test-plan.md). A conversation that spent its pool is refused by the
// gate (not by the fake: the `[e2e:heavy]` result itself is a success), the pools are distinct (a new thread is
// allowed), the day pool set in /settings applies to the next turn and to the team-note generation with no deploy,
// and the dashboard card shows the metered tokens with the not-a-bill note. Serial: UM-E1..E4 share state; runs in
// project `usage`, after every other signed-in spec, because it lowers the day pool and restores it in afterAll.
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { clearChatPause } from "./support/chat-state";
import { toast } from "./support/toast";
import { SEED_ITEMS } from "./support/seed-constants";

test.describe.configure({ mode: "serial" });

const ITEM = SEED_ITEMS.claimedThisYear;
const DEFAULT_DAY = "1000000";
const LOWERED_DAY = "250000";
const THREAD_REFUSAL = /Ta rozmowa wykorzystała swoją pulę/;
const DAY_REFUSAL = /Dzisiejsza pula czatu wykorzystana/;

let shareHrefOfB = "";

const pane = (page: Page) => page.getByRole("region", { name: "Rozmowa" });
const poolCard = (page: Page) => page.getByRole("region", { name: "Pula czatu" });

async function setDayPool(page: Page, size: string) {
  await page.goto("/settings");
  const field = poolCard(page).getByLabel("Pula dzienna (tokeny)");
  await field.fill(size);
  await expect(field).toHaveValue(size);
  await poolCard(page).getByRole("button", { name: "Zapisz pulę" }).click();
  await expect(toast(page)).toContainText("Zapisano pulę.");
}

async function ask(page: Page, question: string) {
  await pane(page).getByLabel("Twoje pytanie").fill(question);
  await pane(page).getByRole("button", { name: "Wyślij" }).click();
  await expect(pane(page).getByRole("status")).toHaveText("Odpowiedź gotowa.", { timeout: 20_000 });
}

test.beforeAll(async ({ request }) => {
  const res = await request.get("/api/health/ready");
  expect(await res.text(), "the E2E portal must run the scripted chat fake").toMatch(/^chat=fake( |$)/m);
  // item-chat's limit case leaves the chat paused; `paused` comes before the pools in the guard order.
  clearChatPause();
});

test.afterAll(async ({ browser }) => {
  // Whatever happened, the next suite run starts from the default day pool.
  const context = await browser.newContext({ storageState: "playwright/.auth/owner.json" });
  try {
    const page = await context.newPage();
    await setDayPool(page, DEFAULT_DAY);
  } finally {
    await context.close();
  }
});

test("usage-metering UM-E1: a heavy turn spends the thread pool, the meter shows it and the next turn is refused", async ({
  page,
}) => {
  await page.goto(`/items/${ITEM.id}`);
  await pane(page).getByRole("button", { name: "Nowy wątek" }).click();
  await expect(pane(page).getByText("Ten wątek jest jeszcze pusty.")).toBeVisible();
  await ask(page, `E2E pula [e2e:heavy] ${Date.now()}`);

  await expect(pane(page).getByText(/Ta rozmowa:\s*300\s200\s*\/\s*200\s000 tokenów/)).toBeVisible();
  await expect(pane(page).getByText(THREAD_REFUSAL)).toBeVisible();
  // The textarea stays editable; a typed follow-up still cannot be sent.
  await pane(page).getByLabel("Twoje pytanie").fill("Kolejne pytanie po wyczerpaniu puli");
  await expect(pane(page).getByRole("button", { name: "Wyślij" })).toBeDisabled();
  await expect(pane(page).getByText("To jest przykładowa odpowiedź")).toHaveCount(1);
});

test("usage-metering UM-E2: the pools are distinct, a new thread on the same item is allowed", async ({ page }) => {
  await page.goto(`/items/${ITEM.id}`);
  await pane(page).getByRole("button", { name: "Nowy wątek" }).click();
  await expect(pane(page).getByText(THREAD_REFUSAL)).toHaveCount(0);
  await ask(page, `E2E pula druga rozmowa ${Date.now()}`);
  await expect(pane(page).getByText(/Ta rozmowa:.*\/.*200\s?000 tokenów/)).toBeVisible();
  const link = pane(page).getByRole("link", { name: "Podsumuj i wyślij" });
  await expect(link).toBeVisible();
  shareHrefOfB = (await link.getAttribute("href")) ?? "";
  expect(shareHrefOfB).toContain("/share?thread=");
});

test("usage-metering UM-E3: the day pool set in /settings refuses the next chat turn and the team-note generation", async ({
  page,
}) => {
  try {
    await setDayPool(page, LOWERED_DAY);

    // The B thread is still under its own pool; only the day pool refuses it.
    await page.goto(`/items/${ITEM.id}`);
    await page.goto(shareHrefOfB.replace(/\/share\?.*/, ""));
    await expect(pane(page).getByText(DAY_REFUSAL)).toBeVisible();
    await pane(page).getByLabel("Twoje pytanie").fill("Kolejne pytanie po wyczerpaniu puli dziennej");
    await expect(pane(page).getByRole("button", { name: "Wyślij" })).toBeDisabled();

    // The note: the share page refuses with the same day-pool copy and writes no draft.
    await page.goto(shareHrefOfB);
    await expect(page.getByRole("region", { name: "Podsumuj i wyślij" }).getByText(DAY_REFUSAL)).toBeVisible();
  } finally {
    await setDayPool(page, DEFAULT_DAY);
  }
});

test("usage-metering UM-E4: the dashboard card shows today's tokens and the not-a-bill sentence", async ({ page }) => {
  await page.goto("/");
  const card = page.getByRole("region", { name: "Zużycie Claude" });
  await expect(card.getByText("Dziś (czat, notatki, podglądy)")).toBeVisible();
  await expect(card.getByText(/\d[\d\s]*\s\/\s1\s?000\s?000/)).toBeVisible();
  await expect(card.getByText(/nie rachunek: subskrypcja nie nalicza opłat za wywołanie/)).toBeVisible();
});
