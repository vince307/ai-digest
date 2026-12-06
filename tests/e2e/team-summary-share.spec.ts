// Risk: team-summary-share (S-05; no id in test-plan.md, nearest are #5 "transcript is data" and #7 "no secrets shown").
// A complete chat answer is the only way into a team note; the note is generated through the real route, adapter and
// share.db (only the model's `query` is the guarded E2E fake), the owner's edits persist in share.db, and the mail
// reaches every valid recipient exactly once, through the SMTP sink. Serial: one note flows through the cases in order;
// runs in project `share`, after every other signed-in spec (chat-wide pause, budget and slot state). Signed-in session.
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { clearChatPause } from "./support/chat-state";
import { mailCount, waitForMailAfter } from "./support/mailbox";
import { SEED_ITEMS, SINK_REJECT_ADDRESS } from "./support/seed-constants";
import { isErrorReport } from "./support/reports";
import { toast } from "./support/toast";

test.describe.configure({ mode: "serial" });

// Subscription guard: a reused server never went through `portal-local.sh` and could carry a real token.
test.beforeAll(async ({ request }) => {
  const res = await request.get("/api/health/ready");
  expect(await res.text(), "the E2E portal must run the scripted chat fake").toMatch(/^chat=fake( |$)/m);
  // item-chat's limit case leaves the chat paused for an hour; this spec starts from an open chat.
  clearChatPause();
});

const READY = SEED_ITEMS.claimedThisYear;
const A = `e2e-a-${Date.now()}@e2e.invalid`;
const B = `e2e-b-${Date.now()}@e2e.invalid`;
const FAKE_SUBJECT = "E2E team note";
const EDIT = `Ręczna poprawka ${Date.now()} <script>alert(1)</script>`;
let shareUrl = "";

const pane = (page: Page) => page.getByRole("region", { name: "Rozmowa" });
const composer = (page: Page) => page.getByRole("region", { name: "Podsumuj i wyślij" });

async function openShare(page: Page) {
  await page.goto(shareUrl);
  await expect(composer(page).getByLabel("Edytuj Markdown")).toBeVisible();
}

test("team-summary-share: no entry link before a complete answer, then the link starts a draft with the fake subject", async ({
  page,
}) => {
  await page.goto(`/items/${READY.id}`);
  await expect(pane(page).getByLabel("Twoje pytanie")).toBeVisible();
  await pane(page).getByRole("button", { name: "Nowy wątek" }).click();
  await expect(pane(page).getByText("Ten wątek jest jeszcze pusty.")).toBeVisible();
  await expect(pane(page).getByRole("link", { name: "Podsumuj i wyślij" })).toHaveCount(0);

  // A stopped answer is not a complete one: still no link.
  await pane(page).getByLabel("Twoje pytanie").fill(`E2E notatka stop [e2e:long] ${Date.now()}`);
  await pane(page).getByRole("button", { name: "Wyślij" }).click();
  // #143: the long scripted answer (40 lines, ~6 s) keeps the turn open until Stop, and `force` skips the stability wait
  // while the follow scroll moves the button; the stopped state below is the proof.
  await expect(pane(page).locator('[data-chat-live="streaming"]')).toContainText("Linia 1");
  await pane(page).getByRole("button", { name: "Zatrzymaj" }).click({ force: true });
  await expect(pane(page).getByRole("status")).toHaveText("Generowanie zatrzymane.");
  await expect(pane(page).getByRole("link", { name: "Podsumuj i wyślij" })).toHaveCount(0);

  // A complete answer in the same thread opens the way in.
  await pane(page).getByLabel("Twoje pytanie").fill(`E2E notatka ${Date.now()}`);
  await pane(page).getByRole("button", { name: "Wyślij" }).click();
  await expect(pane(page).getByRole("status")).toHaveText("Odpowiedź gotowa.");
  const link = pane(page).getByRole("link", { name: "Podsumuj i wyślij" });
  await expect(link).toBeVisible();
  await link.click();

  // The generation starts by itself and ends in an editable draft.
  await expect(composer(page).getByLabel("Sugerowany temat")).toHaveValue(FAKE_SUBJECT, {
    timeout: 20_000, // the fake streams the note in ~3 s
  });
  await expect(composer(page).getByLabel("Edytuj Markdown")).toHaveValue(/Key insight/);
  shareUrl = page.url();
  expect(shareUrl).toContain(`/items/${READY.id}/share?thread=`);
});

test("team-summary-share: an edit of the draft is still there after a reload (autosave in share.db)", async ({
  page,
}) => {
  await openShare(page);
  const editor = composer(page).getByLabel("Edytuj Markdown");
  await editor.fill(`${EDIT}\n\n## Next step\nShare it.`);
  await expect(composer(page).getByRole("status")).toHaveText("Szkic zapisany.");
  await page.reload();
  await expect(composer(page).getByLabel("Edytuj Markdown")).toHaveValue(
    new RegExp(`Ręczna poprawka ${EDIT.split(" ")[2]}`),
  );
});

test("team-summary-share: an invalid address is refused per address and the draft is kept", async ({ page }) => {
  const before = mailCount();
  await openShare(page);
  await composer(page).getByLabel("Odbiorcy (adresy po przecinku)").fill(`${A}, to-nie-adres`);
  await composer(page).getByRole("button", { name: "Wyślij", exact: true }).click();
  await expect(composer(page).getByRole("alert")).toContainText("Niepoprawne adresy: to-nie-adres");
  await expect(composer(page).getByLabel("Edytuj Markdown")).toHaveValue(/Ręczna poprawka/);
  expect(mailCount(), "nothing is sent while one address is invalid").toBe(before);
});

// Risk: portal-error-alarms (OB-246 StalePageNotice in the share composer). After a deploy the open share page holds
// action ids the new server no longer knows: the draft must stay, the refresh notice must show and `action_skew` is
// reported. Real 409 shape on the action POST (nothing reaches the server). Kept in this serial spec because reaching a
// draft needs a chat generation, which owns the chat-wide slot (plan said action-skew.spec.ts; see handoff).
test("portal-error-alarms: a skewed share action keeps the draft, shows the refresh notice and reports action_skew", async ({
  page,
}) => {
  await openShare(page);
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
  const editor = composer(page).getByLabel("Edytuj Markdown");
  const draft = `Szkic po wdrożeniu ${Date.now()}`;
  const report = page.waitForRequest(isErrorReport);
  await editor.fill(draft);
  await expect(
    composer(page).getByText("Portal został zaktualizowany. Odśwież stronę, żeby kontynuować."),
  ).toBeVisible();
  await expect(editor).toHaveValue(draft);
  expect((await report).postDataJSON()).toMatchObject({ kind: "action_skew" });
  expect(((await report).postDataJSON() as { build?: string }).build).toBeDefined();
});

test("team-summary-share: two valid recipients get one mail with the subject, escaped Markdown and the source line", async ({
  page,
}) => {
  const before = mailCount();
  await openShare(page);
  await composer(page).getByLabel("Odbiorcy (adresy po przecinku)").fill(`${A}, ${B}`);
  await composer(page).getByRole("button", { name: "Wyślij", exact: true }).click();
  await expect(composer(page).locator('[data-share-state="sent"]')).toContainText("Przekazano do wysyłki");

  const mail = await waitForMailAfter(before);
  expect(mailCount(), "one message for both recipients").toBe(before + 1);
  expect(mail).toContain(`Subject: ${FAKE_SUBJECT}`);
  expect(mail).toContain(A);
  expect(mail).toContain(B);
  expect(mail).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  // The plain-text part carries the Markdown as typed; the HTML part must hold it only escaped.
  expect(mail.slice(mail.indexOf("Content-Type: text/html"))).not.toContain("<script>");
  // The mailbox helper decodes quoted-printable per byte, so the Polish title is asserted by the URL beside it.
  expect(mail).toMatch(new RegExp(`Source: \\[[^\\]]+\\]\\(https://www\\.youtube\\.com/watch\\?v=${READY.id}\\)`));
});

test("team-summary-share: the copy buttons put the Markdown and the Slack text on the clipboard", async ({ page }) => {
  await openShare(page);
  const area = composer(page);
  const live = toast(page);
  await area.getByRole("button", { name: "Kopiuj Markdown" }).click();
  await expect(live).toHaveText("Skopiowano Markdown.");
  const md = await page.evaluate(() => navigator.clipboard.readText());
  expect(md).toContain("Ręczna poprawka");
  expect(md).toContain("<script>alert(1)</script>");
  expect(md).toContain(`Source: [${READY.title}]`);
  await area.getByRole("button", { name: "Kopiuj dla Slacka" }).click();
  await expect(live).toHaveText("Skopiowano dla Slacka.");
  const slack = await page.evaluate(() => navigator.clipboard.readText());
  expect(slack).toContain("Ręczna poprawka");
  expect(slack).not.toContain("## ");
});

// Risk OB-135 (chat-share-obs-fixes; test-plan #6 nearest, the send outcome): the SMTP server refuses one of two
// recipients at RCPT TO. The mail goes to the accepted one only and the owner is told it was a partial send.
test("team-summary-share: a recipient the server refuses makes a partial send, the mail is delivered once for the accepted one", async ({
  page,
}) => {
  const accepted = `e2e-ok-${Date.now()}@e2e.invalid`;
  // A new thread with a complete answer: the note of the earlier cases is already sent.
  await page.goto(`/items/${READY.id}`);
  await expect(pane(page).getByLabel("Twoje pytanie")).toBeVisible();
  await pane(page).getByRole("button", { name: "Nowy wątek" }).click();
  await expect(pane(page).getByText("Ten wątek jest jeszcze pusty.")).toBeVisible();
  await pane(page).getByLabel("Twoje pytanie").fill(`E2E częściowa ${Date.now()}`);
  await pane(page).getByRole("button", { name: "Wyślij" }).click();
  await expect(pane(page).getByRole("status")).toHaveText("Odpowiedź gotowa.");
  await pane(page).getByRole("link", { name: "Podsumuj i wyślij" }).click();
  await expect(composer(page).getByLabel("Sugerowany temat")).toHaveValue(FAKE_SUBJECT, { timeout: 20_000 });
  const url = page.url();

  const before = mailCount();
  await composer(page).getByLabel("Odbiorcy (adresy po przecinku)").fill(`${accepted}, ${SINK_REJECT_ADDRESS}`);
  await composer(page).getByRole("button", { name: "Wyślij", exact: true }).click();
  const block = composer(page).locator('[data-share-state="partial"]');
  await expect(block).toContainText("Przekazano do wysyłki do 1 z 2 adresów.");
  await expect(block).toContainText(SINK_REJECT_ADDRESS);

  const mail = await waitForMailAfter(before);
  expect(mailCount(), "one message").toBe(before + 1);
  expect(mail).toContain(accepted);
  // The To header still lists both (the envelope is what the server refused); the sink stored one delivery.

  await page.goto(url);
  await expect(composer(page).locator('[data-share-state="partial"]')).toContainText("Serwer odrzucił część adresów.");
});
