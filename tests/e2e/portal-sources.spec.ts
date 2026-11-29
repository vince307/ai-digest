// Risk: portal-sources (S-06; no source risk id in test-plan.md). The owner manages sources from the portal:
// network-free refusals leave the list unchanged, and a confirmed removal writes the store (data/sources.yaml, the
// root file untouched) and shows on the dashboard. The successful add stays in Vitest (the SSRF guard refuses every
// loopback fixture and E2E never reaches a real feed or YouTube). The anonymous side is portal-sources.anon.spec.ts.
// Serial: the removal changes the list the refusal tests count. Signed-in session (project `chromium`).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { SEED_SOURCES } from "./support/seed-constants";

test.describe.configure({ mode: "serial" });

// Key guard: a reused server (`reuseExistingServer` outside CI) never went through `portal-local.sh`, so it could carry
// a YouTube key. Every add test below needs channels disabled; anything else stops the suite here.
test.beforeAll(async ({ request }) => {
  const res = await request.get("/api/health/ready");
  expect(await res.text(), "the E2E portal must run without YOUTUBE_API_KEY").toMatch(/^sources_channels=disabled$/m);
});

const host = (url: string) => new URL(url).host;
const root = () => {
  const dir = process.env.AI_DIGEST_E2E_DIR;
  expect(dir, "AI_DIGEST_E2E_DIR is set by playwright.config.ts").toBeTruthy();
  return join(dir!, "root");
};
const list = (page: Page) => page.getByRole("region", { name: "Źródła" });
const rows = (page: Page) => list(page).getByRole("listitem");
const message = (page: Page) => page.getByRole("region", { name: "Dodaj źródło" }).getByRole("status");

async function open(page: Page) {
  await page.goto("/sources");
  await expect(list(page)).toBeVisible();
  // The form is hydrated once the field keeps what is typed.
  const field = page.getByLabel("Adres kanału (@nazwa) lub kanału RSS/Atom");
  await field.fill("x");
  await expect(field).toHaveValue("x");
  await field.fill("");
}

async function submit(page: Page, input: string) {
  await page.getByLabel("Adres kanału (@nazwa) lub kanału RSS/Atom").fill(input);
  await page.getByRole("button", { name: "Dodaj" }).click();
}

test("portal-sources: the nav entry opens the page listing the seeded sources with their kinds", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Źródła" }).first().click();
  await expect(page).toHaveURL(/\/sources$/);
  await expect(page.getByRole("heading", { name: "Źródła", level: 1 })).toBeVisible();
  await expect(rows(page).filter({ hasText: SEED_SOURCES.steady })).toContainText("Kanał");
  await expect(rows(page).filter({ hasText: host(SEED_SOURCES.empty) })).toContainText("Blog");
  await expect(rows(page).filter({ hasText: host(SEED_SOURCES.removable) })).toContainText("Blog");
});

for (const refusal of [
  { name: "text that is no source", input: "to nie jest adres", words: "Podaj @nazwę kanału YouTube" },
  { name: "a loopback address", input: "http://127.0.0.1:3103/feed", words: "nie jest publicznym adresem" },
  { name: "a channel while the portal has no key", input: "@e2e-new", words: "portal nie ma klucza YouTube" },
  { name: "a source already listed", input: SEED_SOURCES.empty, words: "To źródło już jest na liście." },
]) {
  test(`portal-sources: ${refusal.name} is refused with its message and the list stays as it was`, async ({ page }) => {
    await open(page);
    const before = await rows(page).count();
    expect(before).toBeGreaterThan(0);
    await submit(page, refusal.input);
    await expect(message(page)).toContainText(refusal.words);
    await expect(rows(page)).toHaveCount(before);
    await expect(rows(page).filter({ hasText: "e2e-new" })).toHaveCount(0);
    await expect(rows(page).filter({ hasText: "127.0.0.1" })).toHaveCount(0);
  });
}

test("portal-sources: Anuluj keeps the row and the store untouched", async ({ page }) => {
  // Server Action POSTs carry a `next-action` header; „Anuluj” must issue none (a fired action would otherwise show
  // only as a row-visibility timeout).
  const posts: string[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && req.headers()["next-action"] !== undefined) posts.push(req.url());
  });
  await open(page);
  const row = rows(page).filter({ hasText: host(SEED_SOURCES.removable) });
  await row.getByRole("button", { name: "Usuń" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(`Usunąć „${host(SEED_SOURCES.removable)}”?`);
  expect(posts, "opening the dialog fires no Server Action").toHaveLength(0);
  await dialog.getByRole("button", { name: "Anuluj" }).click();
  await expect(dialog).toBeHidden();
  expect(posts, "Anuluj fires no Server Action").toHaveLength(0);
  await expect(row).toBeVisible();
  await page.reload();
  expect(posts, "no Server Action after the reload either").toHaveLength(0);
  await expect(rows(page).filter({ hasText: host(SEED_SOURCES.removable) })).toBeVisible();
  expect(existsSync(join(root(), "data", "sources.yaml"))).toBe(false);
});

test("portal-sources: a confirmed removal leaves /sources and the dashboard, lands in data/sources.yaml and spares the root file", async ({
  page,
}) => {
  const seedBytes = readFileSync(join(root(), "sources.yaml"));
  await open(page);
  const row = rows(page).filter({ hasText: host(SEED_SOURCES.removable) });
  await row.getByRole("button", { name: "Usuń" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Usuń bezpowrotnie" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  // The row is gone with its button: the focus goes to the list heading, not to <body>.
  await expect(page.getByRole("heading", { name: "Źródła", level: 2 })).toBeFocused();
  await expect(rows(page).filter({ hasText: host(SEED_SOURCES.removable) })).toHaveCount(0);
  await expect(rows(page).filter({ hasText: SEED_SOURCES.steady })).toBeVisible();

  // After a reload the page still lacks it: the change is in the store, not in client state.
  await page.reload();
  await expect(rows(page).filter({ hasText: SEED_SOURCES.steady })).toBeVisible();
  await expect(rows(page).filter({ hasText: host(SEED_SOURCES.removable) })).toHaveCount(0);

  await page.goto("/");
  const dashboard = page.getByRole("region", { name: "Źródła z problemem" });
  await expect(dashboard.getByRole("listitem").filter({ hasText: SEED_SOURCES.steady })).toHaveCount(0);
  await expect(dashboard.getByRole("listitem").filter({ hasText: host(SEED_SOURCES.removable) })).toHaveCount(0);

  // The store is the data file; the pre-switch root file is byte-identical to what the seed wrote.
  const store = readFileSync(join(root(), "data", "sources.yaml"), "utf8");
  expect(store).not.toContain(SEED_SOURCES.removable);
  expect(store).toContain(SEED_SOURCES.steady);
  expect(readFileSync(join(root(), "sources.yaml")).equals(seedBytes)).toBe(true);
});
