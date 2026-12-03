// Risk: portal-client-errors (OB-211 Server Action version skew, OB-222 stream failures). After a deploy the open page
// holds action ids the new server no longer knows: the form must keep the owner's draft, ask for a refresh and report
// `action_skew`. The skew is the real Next response shape (409, x-nextjs-action-not-found, text/plain), fulfilled on the
// action POST, so nothing reaches the server or writes. A 502 on the chat route must show the chat's failure sentence
// and a `stream` report with `http_502`. Signed-in session (project `chromium`).
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { SEED_ITEMS, SEED_SOURCES } from "./support/seed-constants";
import { isErrorReport } from "./support/reports";


async function skewActions(page: Page) {
  await page.route("**/*", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"] !== undefined) {
      await route.fulfill({
        status: 409,
        headers: { "x-nextjs-action-not-found": "1", "content-type": "text/plain" },
        body: "Server action not found.",
      });
    } else {
      await route.fallback();
    }
  });
}

test("portal-client-errors: a skewed prompt save keeps the draft, asks for a refresh and reports action_skew", async ({
  page,
}) => {
  await page.goto("/settings");
  await skewActions(page);
  const card = page.getByRole("region", { name: "Prompt streszczania filmów" });
  const editor = card.getByLabel("Treść promptu");
  const draft = `Szkic promptu ${Date.now()}`;
  // Wait for hydration first: a fill before it is merged with React's initial value (#155). The marker is client-only.
  await expect(async () => {
    await editor.fill("x");
    await expect(card).toContainText("niezapisane zmiany", { timeout: 1000 });
  }).toPass();
  await editor.fill(draft);
  const save = card.getByRole("button", { name: "Zapisz prompt" });
  await expect(save).toBeEnabled();
  const report = page.waitForRequest((r) => isErrorReport(r));
  await save.click();
  await expect(card.getByText("Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.")).toBeVisible();
  await expect(editor).toHaveValue(draft);
  expect((await report).postDataJSON()).toMatchObject({ kind: "action_skew", route: "/settings" });
});

test("portal-client-errors: a skewed removal shows the refresh prompt inside the dialog and reports action_skew", async ({
  page,
}) => {
  await page.goto("/sources");
  const list = page.getByRole("region", { name: "Źródła" });
  const row = list.getByRole("listitem").filter({ hasText: new URL(SEED_SOURCES.empty).host });
  await skewActions(page);
  await row.getByRole("button", { name: "Usuń" }).click();
  const dialog = page.getByRole("alertdialog");
  const report = page.waitForRequest((r) => isErrorReport(r));
  await dialog.getByRole("button", { name: "Usuń bezpowrotnie" }).click();
  await expect(dialog.getByText("Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.")).toBeVisible();
  expect((await report).postDataJSON()).toMatchObject({ kind: "action_skew", route: "/sources" });
  await expect(dialog).toBeVisible();
  // The busy buttons dropped the focus; it comes back to „Anuluj”, never the destructive button (visual gate).
  await expect(dialog.getByRole("button", { name: "Anuluj" })).toBeFocused();
});

test("portal-client-errors: a 502 from the chat route shows the failure sentence and reports stream http_502", async ({
  page,
}) => {
  await page.route("**/api/items/*/chat", (route) =>
    route.request().method() === "POST" ? route.fulfill({ status: 502, body: "bad gateway" }) : route.fallback(),
  );
  await page.goto(`/items/${SEED_ITEMS.claimedThisYear.id}`);
  const pane = page.getByRole("region", { name: "Rozmowa" });
  const question = pane.getByLabel("Twoje pytanie");
  await question.fill(`E2E 502 ${Date.now()}`);
  const report = page.waitForRequest((r) => isErrorReport(r));
  await pane.getByRole("button", { name: "Wyślij" }).click();
  await expect(pane.getByText("Nie udało się dokończyć odpowiedzi.").first()).toBeVisible();
  expect((await report).postDataJSON()).toMatchObject({ kind: "stream", reason: "http_502" });
});
