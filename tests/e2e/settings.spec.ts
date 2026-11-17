// Risks (S-07 filters-prompts-model; no ids in test-plan.md):
//  settings-filters — the owner's filters land in the data store (data/sources.yaml) and never in the root seed file;
//  settings-prompt-versions — every save is a new version, „Przywróć” restores the CLICKED version as a new one, and
//  „Przywróć domyślny” returns the built-in text. settings-preview — the preview shows the candidate beside the stored summary and writes nothing (only the model's
//  `query` is the guarded E2E fake; no `[e2e:limit]` case: it would write the chat-wide pause into the shared root).
//  The gate is settings.anon.spec.ts. Serial; runs in project `settings`, after every other signed-in spec (it writes
//  data/sources.yaml and uses the chat's slot, pause and budget). Signed-in session.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { clearChatPause } from "./support/chat-state";
import { SEED_ITEMS } from "./support/seed-constants";

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ request }) => {
  const res = await request.get("/api/health/ready");
  expect(await res.text(), "the E2E portal must run the scripted chat fake").toMatch(/^chat=fake( |$)/m);
  // item-chat's limit case leaves the chat paused for an hour; the preview starts from an open chat.
  clearChatPause();
});

const root = () => {
  const dir = process.env.AI_DIGEST_E2E_DIR;
  expect(dir, "AI_DIGEST_E2E_DIR is set by playwright.config.ts").toBeTruthy();
  return join(dir!, "root");
};

const filtersCard = (page: Page) => page.getByRole("region", { name: "Filtry" });
const videoCard = (page: Page) => page.getByRole("region", { name: "Prompt streszczania filmów" });

async function saveFilters(page: Page, minDuration: string, maxAge: string) {
  const card = filtersCard(page);
  await card.getByLabel("Minimalna długość filmu (sekundy)").fill(minDuration);
  await card.getByLabel("Maksymalny wiek materiału (dni)").fill(maxAge);
  await card.getByRole("button", { name: "Zapisz filtry" }).click();
}

test("usage-metering: the „Pula czatu” card shows both sizes, their ranges and today's use with the not-a-bill note", async ({
  page,
}) => {
  await page.goto("/settings");
  const card = page.getByRole("region", { name: "Pula czatu" });
  await expect(card.getByLabel("Pula jednej rozmowy (tokeny)")).toHaveValue("200000");
  await expect(card.getByLabel("Pula dzienna (tokeny)")).toHaveValue("1000000");
  await expect(card.locator("[data-pool-today]")).toContainText("nie nalicza opłat za wywołanie");
});

test("settings-filters: saved filters survive a reload, sit in data/sources.yaml and leave the root file alone; an out-of-range value is refused", async ({
  page,
}) => {
  await page.goto("/settings");
  const card = filtersCard(page);
  const minField = card.getByLabel("Minimalna długość filmu (sekundy)");
  await expect(minField).toHaveValue("180");
  // Hydrated once the field keeps what is typed.
  await minField.fill("181");
  await expect(minField).toHaveValue("181");

  // Out of range: the browser's own min/max would stop the submit, so the check under test is the server's.
  await card.locator("form").evaluate((f: HTMLFormElement) => (f.noValidate = true));
  await saveFilters(page, "99999", "21");
  await expect(card.getByRole("status")).toContainText("Wartość poza dozwolonym zakresem.");

  await saveFilters(page, "240", "21");
  await expect(card.getByRole("status")).toContainText("Zapisano filtry.");

  await page.reload();
  await expect(filtersCard(page).getByLabel("Minimalna długość filmu (sekundy)")).toHaveValue("240");
  await expect(filtersCard(page).getByLabel("Maksymalny wiek materiału (dni)")).toHaveValue("21");

  const data = readFileSync(join(root(), "data", "sources.yaml"), "utf8");
  expect(data).toMatch(/min_duration_sec:\s*240\b/);
  expect(data).toMatch(/max_age_days:\s*21\b/);
  const seed = readFileSync(join(root(), "sources.yaml"), "utf8");
  expect(seed).toMatch(/min_duration_sec:\s*180\b/);
  expect(seed).toMatch(/max_age_days:\s*10\b/);

  // Cleanup through the product: the seed values again (the same file backs other specs' dashboards).
  await saveFilters(page, "180", "10");
  await expect(filtersCard(page).getByRole("status")).toContainText("Zapisano filtry.");
  await page.reload();
  await expect(filtersCard(page).getByLabel("Minimalna długość filmu (sekundy)")).toHaveValue("180");
});

test("settings-prompt-versions: a restore brings back the clicked version as a new one, then the default returns the built-in text", async ({
  page,
}) => {
  await page.goto("/settings");
  const card = videoCard(page);
  const editor = card.getByLabel("Treść promptu");
  await expect(editor).toBeVisible();
  const builtIn = await editor.inputValue();
  expect(builtIn.length).toBeGreaterThan(50);
  await expect(card.getByRole("button", { name: "Przywróć domyślny" })).toHaveCount(0);

  const stamp = Date.now();
  const first = `${builtIn}\nE2E wersja pierwsza ${stamp}`;
  const second = `${builtIn}\nE2E wersja druga ${stamp}`;
  const versions = card.getByRole("list", { name: "Zapisane wersje" });

  async function save(text: string) {
    await editor.fill(text);
    await expect(card).toContainText("niezapisane zmiany");
    await card.getByRole("button", { name: "Zapisz prompt" }).click();
    await expect(card.getByRole("status").filter({ hasText: "Zapisano nową wersję promptu." })).toBeVisible();
    await expect(editor).toHaveValue(text);
    await expect(card).not.toContainText("niezapisane zmiany");
  }

  await save(first);
  await expect(versions.getByRole("listitem")).toHaveCount(1);
  await save(second);
  await expect(versions.getByRole("listitem")).toHaveCount(2);
  await expect(versions.getByRole("listitem").filter({ hasText: "Wersja 2" })).toContainText("aktywna");

  // Over an unsaved edit the restore asks first: the focus lands on „Anuluj” (never on the replacing action) and
  // „Anuluj” hands it back to the row's „Przywróć” (visual gate 6.4).
  await editor.fill(`${second}\nniezapisane`);
  const firstRow = versions.getByRole("listitem").filter({ hasText: "Wersja 1" });
  await firstRow.getByRole("button", { name: "Przywróć" }).click();
  await expect(firstRow).toContainText("Niezapisane zmiany w edytorze zostaną zastąpione.");
  await expect(firstRow.getByRole("button", { name: "Anuluj" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(firstRow.getByRole("button", { name: "Przywróć", exact: true })).toBeFocused();
  await editor.fill(second);
  await expect(card).not.toContainText("niezapisane zmiany");

  // Restore the FIRST version (not the newest): the editor shows its text and a third version is active.
  await versions
    .getByRole("listitem")
    .filter({ hasText: "Wersja 1" })
    .getByRole("button", { name: "Przywróć" })
    .click();
  await expect(card.getByRole("status").filter({ hasText: "Przywrócono wybraną wersję" })).toBeVisible();
  await expect(editor).toHaveValue(first);
  await expect(versions.getByRole("listitem")).toHaveCount(3);
  const third = versions.getByRole("listitem").filter({ hasText: "Wersja 3" });
  await expect(third).toContainText("przywrócona z wersji 1");
  await expect(third).toContainText("aktywna");

  await page.reload();
  await expect(videoCard(page).getByLabel("Treść promptu")).toHaveValue(first);

  // The same question for the default over an unsaved edit: focus on „Anuluj”, back to „Przywróć domyślny”.
  await videoCard(page).getByLabel("Treść promptu").fill(`${first}\nniezapisane`);
  await videoCard(page).getByRole("button", { name: "Przywróć domyślny" }).click();
  await expect(videoCard(page).getByRole("button", { name: "Anuluj" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(videoCard(page).getByRole("button", { name: "Przywróć domyślny", exact: true })).toBeFocused();
  await videoCard(page).getByLabel("Treść promptu").fill(first);
  await expect(videoCard(page)).not.toContainText("niezapisane zmiany");

  // The default: the built-in text is back and no saved version is the active one.
  await videoCard(page).getByRole("button", { name: "Przywróć domyślny" }).click();
  await expect(videoCard(page).getByRole("status").filter({ hasText: "Przywrócono domyślny prompt." })).toBeVisible();
  await expect(videoCard(page).getByLabel("Treść promptu")).toHaveValue(builtIn);
  await expect(videoCard(page).getByRole("list", { name: "Zapisane wersje" })).not.toContainText("aktywna");
});

const ITEM = SEED_ITEMS.claimedThisYear;
const FAKE_TLDR = "Testowy podgląd E2E";

test("settings-preview: the preview shows the candidate beside the stored summary and the item's summary stays unchanged", async ({
  page,
}) => {
  await page.goto(`/items/${ITEM.id}`);
  await expect(page.getByRole("main")).toContainText(SEED_ITEMS.diacriticsTldr);
  await expect(page.getByRole("main")).not.toContainText(FAKE_TLDR);

  await page.goto("/settings");
  const card = page.getByRole("region", { name: "Prompt streszczania filmów" });
  const editor = card.getByLabel("Treść promptu");
  await expect(editor).toBeVisible();
  // Hydrated once the editor flags the unsaved edit; the preview then runs on that unsaved text.
  await editor.fill(`${await editor.inputValue()}\nE2E podgląd ${Date.now()}`);
  await expect(card).toContainText("niezapisane zmiany");

  await card.getByLabel("Materiał do podglądu").selectOption({ label: ITEM.title });
  await card.getByRole("button", { name: "Podgląd" }).click();

  await expect(card.getByRole("status").filter({ hasText: "Podgląd gotowy. Nic nie zostało zapisane." })).toBeVisible();
  await expect(card.getByRole("region", { name: "Podgląd z nowym promptem" })).toContainText(FAKE_TLDR);
  await expect(card.getByRole("region", { name: "Obecne streszczenie" })).toContainText(SEED_ITEMS.diacriticsTldr);

  // Nothing was stored: the item page still shows its own summary, not the candidate.
  await page.goto(`/items/${ITEM.id}`);
  await expect(page.getByRole("main")).toContainText(SEED_ITEMS.diacriticsTldr);
  await expect(page.getByRole("main")).not.toContainText(FAKE_TLDR);
});
