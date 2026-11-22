// Risk: item-chat-turns (S-04; no chat id in test-plan.md, nearest are #5 "transcript is data" and #7 "no secrets shown").
// The owner's question streams through the real route, adapter and chat.db (only the model's `query` is the guarded
// E2E fake), Stop frees the server for the next turn, refusals are visible, saved threads stay readable.
// Serial: the run-active marker and the limit pause are chat-wide state; the limit case runs last. Signed-in session.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { SEED_CHAT, SEED_ITEMS } from "./support/seed-constants";

test.describe.configure({ mode: "serial" });

// Subscription guard: a reused server (`reuseExistingServer` outside CI) never went through `portal-local.sh`, so it
// could carry a real token. Every chat turn below needs the scripted fake; anything else stops the suite here.
test.beforeAll(async ({ request }) => {
  const res = await request.get("/api/health/ready");
  expect(await res.text(), "the E2E portal must run the scripted chat fake").toMatch(/^chat=fake( |$)/m);
});

const READY = SEED_ITEMS.claimedThisYear.id;
const FINAL_WORDS = "Koniec odpowiedzi.";
const FIRST_WORDS = "To jest przykładowa";

const pane = (page: Page) => page.getByRole("region", { name: "Rozmowa" });

async function open(page: Page, id: string) {
  await page.goto(`/items/${id}`);
  await expect(pane(page)).toBeVisible();
  // The composer is hydrated once typing enables the send button.
  await expect(pane(page).getByLabel("Twoje pytanie")).toBeVisible();
}

async function ask(page: Page, question: string) {
  await pane(page).getByLabel("Twoje pytanie").fill(question);
  await pane(page).getByRole("button", { name: "Wyślij" }).click();
}

test("item-chat-turns: a question streams into the pane and the answer is still there after a reload", async ({
  page,
}) => {
  const question = `E2E pytanie ${Date.now()}`;
  await open(page, READY);
  await ask(page, question);
  await expect(pane(page).getByText("Generowanie odpowiedzi…").first()).toBeVisible();
  await expect(pane(page).getByRole("status")).toHaveText("Odpowiedź gotowa.");
  await page.reload();
  const history = pane(page).getByRole("list", { name: "Historia wątku" });
  await expect(history).toContainText(question);
  await expect(history).toContainText(FINAL_WORDS);
  // usage-metering: the meter sits under the history; the scripted fake reports fixed numbers (1 200 tokens a turn).
  await expect(pane(page).locator("[data-chat-usage-thread]")).toContainText("Ta rozmowa:");
  await expect(pane(page).locator("[data-chat-usage-day]")).toContainText("nie nalicza opłat za wywołanie");
});

test("item-chat-turns: Stop keeps the partial answer and a new question starts at once", async ({ page }) => {
  const first = `E2E stop ${Date.now()}`;
  const second = `E2E po stopie ${Date.now()}`;
  await open(page, READY);
  await ask(page, first);
  // The answer being generated (not an earlier one of the thread): its first words prove the turn id is known.
  const live = pane(page).locator('[data-chat-live="streaming"]');
  await expect(live).toContainText(FIRST_WORDS);
  await pane(page).getByRole("button", { name: "Zatrzymaj" }).click();
  await expect(pane(page).getByRole("status")).toHaveText("Generowanie zatrzymane.");
  const history = pane(page).getByRole("list", { name: "Historia wątku" });
  await expect(history).toContainText("Zatrzymano. Zachowano częściową odpowiedź.");
  await expect(history.getByRole("listitem").filter({ hasText: first })).toContainText(FIRST_WORDS);
  await expect(history.getByRole("listitem").filter({ hasText: first })).not.toContainText(FINAL_WORDS);
  // The fake needs 3 s for a whole answer: if Stop had left the server turn running, the one-turn guard would refuse
  // this question (busy) and no second answer would arrive.
  await ask(page, second);
  await expect(pane(page).getByRole("status")).toHaveText("Odpowiedź gotowa.");
  await expect(history.getByRole("listitem").filter({ hasText: second })).toContainText(FINAL_WORDS);
});

test("item-chat-turns: regenerate keeps the previous version under its disclosure", async ({ page }) => {
  await open(page, READY);
  await ask(page, `E2E ponownie ${Date.now()}`);
  await expect(pane(page).getByRole("status")).toHaveText("Odpowiedź gotowa.");
  await pane(page).getByRole("button", { name: "Wygeneruj ponownie" }).click();
  await expect(pane(page).getByText("Generowanie odpowiedzi…").first()).toBeVisible();
  await expect(pane(page).getByText("Poprzednie wersje (1)")).toBeVisible();
});

test("item-chat-turns: an item without context shows its saved thread and refuses a new question", async ({ page }) => {
  await open(page, SEED_ITEMS.noCaptionsOld.id);
  const history = pane(page).getByRole("list", { name: "Historia wątku" });
  await expect(history).toContainText(SEED_CHAT.savedQuestion);
  await expect(history).toContainText(SEED_CHAT.savedAnswer);
  await expect(pane(page)).toContainText("Brak gotowego kontekstu");
  await pane(page).getByLabel("Twoje pytanie").fill("Czy to się wyśle?");
  await expect(pane(page).getByRole("button", { name: "Wyślij" })).toBeDisabled();
});

test("item-chat-turns: a run-active marker refuses a turn with the visible reason", async ({ page }) => {
  const dir = process.env.AI_DIGEST_E2E_DIR;
  expect(dir).toBeTruthy();
  const data = join(dir!, "root", "data");
  const marker = join(data, "run-active");
  // The wrapper's interface: `mode=<m> started=<epoch>` in `<engine root>/data/run-active`.
  mkdirSync(data, { recursive: true });
  writeFileSync(marker, `mode=daily started=${Math.floor(Date.now() / 1000)}\n`);
  try {
    await open(page, READY);
    await expect(pane(page)).toContainText("Rozmowa wstrzymana: biegnie przebieg z harmonogramu.");
    await pane(page).getByLabel("Twoje pytanie").fill("Czy to się wyśle?");
    await expect(pane(page).getByRole("button", { name: "Wyślij" })).toBeDisabled();
  } finally {
    rmSync(marker, { force: true });
  }
  await open(page, READY);
  await expect(pane(page)).not.toContainText("biegnie przebieg z harmonogramu");
});

// Risk OB-111 (chat-share-obs-fixes): an allowed_warning rate-limit event is not a stop; only `rejected` pauses chat.
test("item-chat-turns: a subscription warning does not stop the turn, the answer completes and the next question works", async ({
  page,
}) => {
  await open(page, READY);
  await ask(page, `E2E ostrzeżenie [e2e:warning] ${Date.now()}`);
  await expect(pane(page).getByRole("status")).toHaveText("Odpowiedź gotowa.");
  const history = pane(page).getByRole("list", { name: "Historia wątku" });
  await expect(history).toContainText(FINAL_WORDS);
  await expect(pane(page)).not.toContainText("Rozmowa wstrzymana");
  const next = `E2E po ostrzeżeniu ${Date.now()}`;
  await ask(page, next);
  await expect(history.getByRole("listitem").filter({ hasText: next })).toContainText(FINAL_WORDS);
});

// Risk G2 (chat-share-obs-fixes): a rejected subscription token ends the turn with its own sentence, not a generic error.
test("item-chat-turns: a rejected token ends the turn with the token sentence", async ({ page }) => {
  await open(page, READY);
  await ask(page, `E2E token [e2e:auth] ${Date.now()}`);
  await expect(pane(page).getByRole("status")).toHaveText("Rozmowa niedostępna: subskrypcja odrzuciła token portalu.");
  await expect(pane(page).getByRole("status")).not.toHaveText("Nie udało się dokończyć odpowiedzi.");
});

// Risk G4 (chat-share-obs-fixes): the stream's own 401 sends the owner to login and back to this item. The route
// answers 401 while the page session is still valid (a signed-out refresh would redirect by itself and hide the
// client branch); the proxy's 401 for a missing session is covered by the anon specs.
test("item-chat-turns: a 401 on send redirects to login with the item as next", async ({ page }) => {
  await open(page, READY);
  await page.route(`**/api/items/${READY}/chat`, (route) => route.fulfill({ status: 401, body: "" }));
  // The valid session bounces /login back to the item, so the proof is the navigation request itself.
  const login = page.waitForRequest((r) => r.isNavigationRequest() && new URL(r.url()).pathname === "/login");
  await ask(page, `E2E sesja ${Date.now()}`);
  const url = new URL((await login).url());
  expect(url.search).toBe(`?next=${encodeURIComponent(`/items/${READY}`)}`);
});

test("item-chat-turns: a limit reply pauses chat with the visible reason", async ({ page }) => {
  await open(page, READY);
  await ask(page, "E2E limit [e2e:limit]");
  // G1: the status names the end of the pause (Warsaw time) instead of the bare „Rozmowa wstrzymana.”.
  await expect(pane(page).getByRole("status")).toHaveText(
    /^Rozmowa wstrzymana: limit subskrypcji \(do \d{2}:\d{2}\)\.$/,
  );
  await expect(pane(page)).toContainText("Rozmowa wstrzymana: limit subskrypcji");
  await expect(pane(page).getByRole("button", { name: "Wyślij" })).toBeDisabled();
});
