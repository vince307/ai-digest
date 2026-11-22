// Risks (S-07 filters-prompts-model; no ids in test-plan.md):
//  settings-filters — the owner's filters land in the data store (data/sources.yaml) and never in the root seed file;
//  settings-prompt-versions — every save is a new version, „Przywróć” restores the CLICKED version as a new one, and
//  „Przywróć domyślny” returns the built-in text. settings-preview — the preview shows the candidate beside the stored summary and writes nothing (only the model's
//  `query` is the guarded E2E fake; no `[e2e:limit]` case: it would write the chat-wide pause into the shared root).
//  The gate is settings.anon.spec.ts. Serial; runs in project `settings`, after every other signed-in spec (it writes
//  data/sources.yaml and uses the chat's slot, pause and budget). Signed-in session.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./support/test";
import type { Locator, Page } from "@playwright/test";
import { clearChatPause } from "./support/chat-state";
import { mailCount, waitForRawMailAfter } from "./support/mailbox";
import { SEED_ITEMS, SINK_REJECT_ADDRESS } from "./support/seed-constants";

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
  // #14: a refused save keeps what was typed (an uncontrolled field would be reset by the form action).
  await expect(minField).toHaveValue("99999");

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
  // The versions sit behind a <details> (closed by default); a user-opened one stays open across revalidation.
  const versionsSummary = card.getByText("Wersje promptu");
  async function openVersions(c: Locator = card) {
    const summary = c.getByText("Wersje promptu");
    if (!(await summary.evaluate((el) => el.closest("details")!.open))) await summary.click();
  }

  async function save(text: string) {
    await editor.fill(text);
    await expect(card).toContainText("niezapisane zmiany");
    await card.getByRole("button", { name: "Zapisz prompt" }).click();
    await expect(card.getByRole("status").filter({ hasText: "Zapisano nową wersję promptu." })).toBeVisible();
    await expect(editor).toHaveValue(text);
    await expect(card).not.toContainText("niezapisane zmiany");
  }

  await save(first);
  await openVersions();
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

  // A restore re-renders the card: the user-opened <details> stays open.
  expect(await versionsSummary.evaluate((el) => el.closest("details")!.open)).toBe(true);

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
  await openVersions(videoCard(page));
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

// Risk #1 (test-plan: the digest must not silently go to the wrong place) — facet: the owner's stored list is what the
// portal's test mail addresses, and the server address is never shown or used as a fallback by the portal.
// Serial group; the last test restores the server default so no other spec sees a stored list. The test-mail cap is 5 a
// day and this group sends 2 (a retry under CI=1 could meet the cap: plan "Known risks").
const SERVER_ADDRESS = "unused@e2e.invalid"; // MAIL_TO in playwright.config.ts: must never reach the page or a mail
const ADDR_A = "e2e-owner-a@e2e.invalid";
const ADDR_B = "e2e-owner-b@e2e.invalid";

const recipientsCard = (page: Page) => page.getByRole("region", { name: "Adresy digestu" });
const recipientsField = (page: Page) => recipientsCard(page).getByLabel("Odbiorcy");
const testMailButton = (page: Page) => recipientsCard(page).getByRole("button", { name: "Wyślij mail testowy" });
const testMailStatus = (page: Page) => recipientsCard(page).locator("[data-test-mail-status]");

async function saveRecipients(page: Page, text: string) {
  await recipientsField(page).fill(text);
  await recipientsCard(page).getByRole("button", { name: "Zapisz adresy" }).click();
}

/** The Subject header with RFC 2047 words (Q or B) decoded. */
const subjectOf = (head: string): string =>
  (head.match(/^Subject: (.*)$/im)?.[1] ?? "").replace(
    /=\?UTF-8\?([QB])\?(.*?)\?=/gi,
    (_m, enc: string, body: string) =>
      enc.toUpperCase() === "B"
        ? Buffer.from(body, "base64").toString("utf8")
        : Buffer.from(
            body
              .replace(/_/g, " ")
              .replace(/=([0-9A-F]{2})/gi, (_x, h: string) => String.fromCharCode(parseInt(h, 16))),
            "latin1",
          ).toString("utf8"),
  );

/** Headers of a raw mail with folded lines joined; the body is not needed. */
const headers = (raw: string) => raw.split(/\r?\n\r?\n/)[0]!.replace(/\r?\n[ \t]+/g, " ");

test("digest-recipients (risk #1): with nothing stored the card says the server address is in force and the test mail asks for a saved list", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(recipientsCard(page)).toContainText("Obowiązuje adres z serwera (MAIL_TO).");
  await expect(page.locator("body")).not.toContainText(SERVER_ADDRESS);
  await expect(recipientsField(page)).toHaveValue("");

  const before = mailCount();
  await testMailButton(page).click();
  await expect(testMailStatus(page)).toContainText("Najpierw zapisz adresy");
  expect(mailCount(), "no stored list: the portal must not fall back to MAIL_TO").toBe(before);
});

test("digest-recipients (risk #1): an invalid list is refused and the typed text stays; a valid list survives a reload", async ({
  page,
}) => {
  await page.goto("/settings");
  // Hydrated once the field keeps what is typed.
  await recipientsField(page).fill(ADDR_A);
  await expect(recipientsField(page)).toHaveValue(ADDR_A);

  const bad = `${ADDR_A}, nope`;
  await saveRecipients(page, bad);
  await expect(recipientsCard(page).getByRole("status").first()).toContainText("Niepoprawne: nope");
  await expect(recipientsField(page)).toHaveValue(bad);
  await page.reload();
  await expect(recipientsField(page)).toHaveValue("");

  await saveRecipients(page, `${ADDR_A}; ${ADDR_B.toUpperCase()}`);
  await expect(recipientsCard(page).getByRole("status").first()).toContainText("Zapisano.");
  await page.reload();
  await expect(recipientsField(page)).toHaveValue(`${ADDR_A},${ADDR_B}`);
  await expect(recipientsCard(page)).toContainText("Zapisane adresy: 2.");
  await expect(recipientsCard(page)).not.toContainText("Obowiązuje adres z serwera");
});

test("digest-recipients (risk #1): the test mail reaches every saved address through the SMTP sink, a refused one is reported", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(recipientsField(page)).toHaveValue(`${ADDR_A},${ADDR_B}`);

  const before = mailCount();
  await testMailButton(page).click();
  await expect(testMailStatus(page)).toContainText("Przekazano do wysyłki");
  const raw = await waitForRawMailAfter(before);
  const head = headers(raw);
  expect(head).toContain(ADDR_A);
  expect(head).toContain(ADDR_B);
  expect(head).not.toContain(SERVER_ADDRESS);
  expect(mailCount(), "one mail for all recipients").toBe(before + 1);
  expect(subjectOf(head)).toContain("AI Digest — mail testowy");

  // A refused address: the sink answers 550 for it, the others are accepted, the page names it.
  await saveRecipients(page, `${ADDR_A}, ${SINK_REJECT_ADDRESS}`);
  await expect(recipientsCard(page).getByRole("status").first()).toContainText("Zapisano.");
  await testMailButton(page).click();
  await expect(testMailStatus(page)).toContainText(`Serwer SMTP odrzucił część adresów: ${SINK_REJECT_ADDRESS}`);
});

test("digest-recipients (risk #1): restoring the server address removes the stored list", async ({ page }) => {
  await page.goto("/settings");
  await expect(recipientsCard(page)).toContainText("Zapisane adresy: 2.");
  await recipientsCard(page).getByRole("button", { name: "Przywróć adres z serwera" }).click();
  await expect(recipientsCard(page).getByRole("status").first()).toContainText("Przywrócono adres z serwera.");
  await page.reload();
  await expect(recipientsCard(page)).toContainText("Obowiązuje adres z serwera (MAIL_TO).");
  await expect(recipientsField(page)).toHaveValue("");
  await expect(recipientsCard(page).getByRole("button", { name: "Przywróć adres z serwera" })).toBeDisabled();
});
