// Risks of the Signal restyle of „Źródła” and „Ustawienia” (signal-portal-settings, phase 5) — what only a rendered
// page shows: the two-column split of /sources at the `wide` breakpoint, the delete dialog's content and first focus,
// the settings index as one scrolling row at 400 px, and the prompt editor's client-only „Cofnij zmiany” and closed
// versions block. The file name matches project `settings` (unanchored `settings\.spec\.ts`), which runs in parallel
// with settings.spec.ts, so this spec WRITES NOTHING: no save, no removal, every dialog cancelled, the prompt edit
// only undone. The focus after a real removal is asserted in portal-sources.spec.ts (E2E cannot add a source).
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { SEED_SOURCES } from "./support/seed-constants";

const MOBILE = { width: 400, height: 800 };

async function noHorizontalOverflow(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(client);
}

const box = async (locator: ReturnType<Page["getByRole"]>) => {
  const b = await locator.boundingBox();
  expect(b, "the element has a layout box").not.toBeNull();
  return b!;
};

test("signal-portal-settings-sources-layout: /sources puts the add card beside the list at 1280 px, below it at 1100 px, and does not overflow at 400 px", async ({
  page,
}) => {
  const listCard = page.getByRole("region", { name: "Źródła" });
  const addCard = page.getByRole("region", { name: "Dodaj źródło" });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/sources");
  await expect(listCard).toBeVisible();
  const list1280 = await box(listCard);
  const add1280 = await box(addCard);
  expect(add1280.x).toBeGreaterThan(list1280.x + list1280.width);

  await page.setViewportSize({ width: 1100, height: 900 });
  const list1100 = await box(listCard);
  const add1100 = await box(addCard);
  expect(add1100.y).toBeGreaterThanOrEqual(list1100.y + list1100.height);

  await page.setViewportSize(MOBILE);
  await expect(listCard).toBeVisible();
  await noHorizontalOverflow(page);
});

test("signal-portal-settings-delete-dialog: the confirm dialog names the source, keeps the archive note and focuses „Anuluj”; cancelling writes nothing", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && req.headers()["next-action"] !== undefined) posts.push(req.url());
  });
  await page.goto("/sources");
  const list = page.getByRole("region", { name: "Źródła" });
  const row = list.getByRole("listitem").filter({ hasText: SEED_SOURCES.steady });
  await row.getByRole("button", { name: "Usuń" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByRole("heading", { level: 2 })).toContainText(SEED_SOURCES.steady);
  await expect(dialog).toContainText("Dotychczasowe materiały pozostają w archiwum.");
  await expect(dialog.getByRole("button", { name: "Anuluj" })).toBeFocused();
  await dialog.getByRole("button", { name: "Anuluj" }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toBeVisible();
  expect(posts, "cancelling fires no Server Action").toHaveLength(0);
});

test("signal-portal-settings-index: at 400 px the section index is one scrolling row and the page does not scroll sideways; at 1280 px it sits left of the first section", async ({
  page,
}) => {
  const nav = page.getByRole("navigation", { name: "Sekcje ustawień" });
  await page.setViewportSize(MOBILE);
  await page.goto("/settings");
  await expect(nav).toBeVisible();
  const links = nav.getByRole("link");
  const count = await links.count();
  expect(count).toBeGreaterThan(1);
  const ys = [];
  for (let i = 0; i < count; i++) ys.push((await box(links.nth(i))).y);
  expect(new Set(ys).size, "every index link is on one row").toBe(1);
  const scrolls = await nav.getByRole("list").evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(scrolls, "the row scrolls inside the index").toBe(true);
  await noHorizontalOverflow(page);

  await page.setViewportSize({ width: 1280, height: 900 });
  const index = await box(nav);
  const first = await box(page.getByRole("region", { name: "Adresy digestu" }));
  expect(index.x + index.width).toBeLessThanOrEqual(first.x);
});

test("signal-portal-settings-editor: typing marks the prompt dirty, „Cofnij zmiany” restores the stored text without a Server Action, and the versions block starts closed", async ({
  page,
}) => {
  const posts: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && req.headers()["next-action"] !== undefined) posts.push(req.url());
  });
  await page.goto("/settings");
  const card = page.getByRole("region", { name: "Prompt streszczania filmów" });
  const editor = card.getByLabel("Treść promptu");
  const undo = card.getByRole("button", { name: "Cofnij zmiany" });
  const save = card.getByRole("button", { name: "Zapisz prompt" });
  const stored = await editor.inputValue();
  // Both buttons are already disabled in the server HTML, so they prove nothing about hydration: retry the edit until
  // the client marks it dirty (a fill before hydration can be lost).
  await expect(undo).toBeDisabled();
  await expect(save).toBeDisabled();

  await expect(async () => {
    await editor.fill(`${stored}\nE2E dopisek`);
    await expect(card).toContainText("niezapisane zmiany", { timeout: 1000 });
  }).toPass();
  await expect(undo).toBeEnabled();
  await expect(save).toBeEnabled();

  await undo.click();
  await expect(editor).toHaveValue(stored);
  await expect(undo).toBeDisabled();
  await expect(save).toBeDisabled();
  expect(posts, "undo is client-only").toHaveLength(0);

  const versions = card.locator("details").filter({ hasText: "Wersje promptu" });
  await expect(versions).toHaveJSProperty("open", false);
});
