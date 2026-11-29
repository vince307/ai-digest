// Risk: item-chat-below ICB-E1…ICB-E5 (S-05; no test-plan risk id, nearest is item-chat-turns of S-04). The chat sits
// under the material in one column; while a long answer streams the window follows its end until the reader scrolls up
// (then „↓ do najnowszej” brings it back and moves focus to „Zatrzymaj”); the jump „Rozmowa” focuses the pane heading.
// Window scroll, overflow anchoring and focus exist only in a rendered page. Only the model's `query` is the guarded
// E2E fake (`[e2e:long]`: 40 lines, ~6 s). Serial and its own project (`chat-below`): the chat slot is process-wide.
// At most two chat turns of the suite-wide daily budget (ICB-E1; ICB-E2 and ICB-E3 share one). Signed-in session.
import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { clearChatPause } from "./support/chat-state";
import { SEED_ITEMS } from "./support/seed-constants";

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ request }) => {
  const res = await request.get("/api/health/ready");
  expect(await res.text(), "the E2E portal must run the scripted chat fake").toMatch(/^chat=fake( |$)/m);
});

const READY = SEED_ITEMS.claimedThisYear.id;
const BOTTOM_TOLERANCE = 64;

const pane = (page: Page) => page.getByRole("region", { name: "Rozmowa" });
const live = (page: Page) => pane(page).locator('[data-chat-live="streaming"]');

async function open(page: Page) {
  await page.goto(`/items/${READY}`);
  await expect(pane(page)).toBeVisible();
  await expect(pane(page).getByLabel("Twoje pytanie")).toBeVisible();
}

async function ask(page: Page, question: string) {
  await pane(page).getByLabel("Twoje pytanie").fill(question);
  await pane(page).getByRole("button", { name: "Wyślij" }).click();
}

const metrics = (page: Page) =>
  page.evaluate(() => ({
    y: window.scrollY,
    bottomDistance: document.documentElement.scrollHeight - window.innerHeight - window.scrollY,
    scrollable: document.documentElement.scrollHeight > window.innerHeight,
  }));

test.describe("1280x600", () => {
  test.use({ viewport: { width: 1280, height: 600 } });

  test("ICB-E1: while a long answer streams the window follows its end and keeps „Zatrzymaj” in view", async ({
    page,
  }) => {
    clearChatPause();
    await open(page);
    await ask(page, `E2E dluga odpowiedz [e2e:long] ${Date.now()}`);
    await expect(live(page)).toContainText("Linia 1 ");
    // The page outgrows the viewport while it streams; the bottom stays within the tolerance the whole time.
    await expect.poll(async () => (await metrics(page)).scrollable).toBe(true);
    for (const line of ["Linia 8 ", "Linia 16 ", "Linia 24 "]) {
      await expect(live(page)).toContainText(line);
      await expect.poll(async () => (await metrics(page)).bottomDistance).toBeLessThanOrEqual(BOTTOM_TOLERANCE);
      await expect(pane(page).getByRole("button", { name: "Zatrzymaj" })).toBeInViewport();
    }
    await expect(pane(page).getByRole("status")).toHaveText("Odpowiedź gotowa.");
    const history = pane(page).getByRole("list", { name: "Historia wątku" });
    await expect(history).toContainText("Linia 40 ");
    await expect.poll(async () => (await metrics(page)).bottomDistance).toBeLessThanOrEqual(BOTTOM_TOLERANCE);
    await expect(history.getByRole("listitem").last()).toBeInViewport();
  });

  test("ICB-E2 and ICB-E3: scrolling up stops the follow, „↓ do najnowszej” returns and focuses „Zatrzymaj”", async ({
    page,
  }) => {
    clearChatPause();
    await open(page);
    await ask(page, `E2E przewijanie [e2e:long] ${Date.now()}`);
    await expect(live(page)).toContainText("Linia 4 ");
    await expect.poll(async () => (await metrics(page)).scrollable).toBe(true);
    const jump = page.getByRole("button", { name: "↓ do najnowszej" });
    await expect(jump).toBeHidden();

    // ICB-E2: a wheel over the article (not the sidebar, its own scroller) scrolls the window up mid-stream.
    const article = page.getByRole("article");
    const box = await article.boundingBox();
    if (!box) throw new Error("the article has no box");
    await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 200));
    await page.mouse.wheel(0, -600);
    await expect(jump).toBeVisible();
    // Let the instant-scroll animation of the wheel settle, then the position must hold while the text grows.
    let settled = -1;
    await expect
      .poll(async () => {
        const y = (await metrics(page)).y;
        const same = y === settled;
        settled = y;
        return same;
      })
      .toBe(true);
    const held = settled;
    const growing = live(page).locator("xpath=ancestor-or-self::*[@data-chat-live]");
    const before = (await growing.textContent())?.length ?? 0;
    await expect.poll(async () => ((await growing.textContent())?.length ?? 0) > before + 60).toBe(true);
    expect((await metrics(page)).y).toBe(held);
    expect((await metrics(page)).bottomDistance).toBeGreaterThan(BOTTOM_TOLERANCE);

    // ICB-E3: the button returns to the end of the answer, hides, and focus lands on „Zatrzymaj”.
    await jump.click();
    await expect.poll(async () => (await metrics(page)).bottomDistance).toBeLessThanOrEqual(BOTTOM_TOLERANCE);
    await expect(jump).toBeHidden();
    await expect(pane(page).getByRole("button", { name: "Zatrzymaj" })).toBeFocused();
    await pane(page).getByRole("button", { name: "Zatrzymaj" }).click();
    await expect(pane(page).getByRole("status")).toHaveText("Generowanie zatrzymane.");
  });

  test("ICB-E4: the jump „Rozmowa” lands on the pane heading and focuses it", async ({ page }) => {
    await open(page);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect.poll(async () => (await metrics(page)).y).toBe(0);
    const heading = pane(page).getByRole("heading", { name: "Rozmowa" });
    await expect(heading).not.toBeInViewport();
    await page.getByRole("link", { name: "Rozmowa", exact: true }).click();
    await expect(page).toHaveURL(/#chat$/);
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
  });
});

test("ICB-E5: the pane sits below the article at the article's width, with no overflow at 400 px", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  const article = await page.getByRole("article").boundingBox();
  const chat = await pane(page).boundingBox();
  if (!article || !chat) throw new Error("missing boxes");
  expect(chat.y).toBeGreaterThanOrEqual(article.y + article.height);
  expect(Math.abs(chat.width - article.width)).toBeLessThanOrEqual(1);

  await page.setViewportSize({ width: 400, height: 800 });
  await expect(pane(page)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
    .toBe(true);
});
