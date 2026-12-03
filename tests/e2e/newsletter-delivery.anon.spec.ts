// Risk: newsletter-delivery ND-E1 (slice S-08 newsletter-delivery, plan Phase 5; no test-plan risk id, nearest is risk 6
// „powtórzony run wysyła drugi raz") — a confirmed subscriber gets the owner's edition exactly once, the mail carries the
// one-click unsubscribe headers and footer link, a second run mails nobody again, and the header's one-click POST (no
// Origin, no session) ends the subscription: the confirm link of the sign-up mail then lands on `state=invalid`.
// Real: landing form, proxy gate, door route, newsletter store, engine CLI (build-digest, send, newsletter send) on a
// scratch root, SMTP sink. Modelled on newsletter.anon.spec.ts. Project `list-delivery` (after `subscribers`; `anon` ignores it).
import { expect, test } from "./support/test";
import { headers, mailCount, mailsTo, waitForLinkTo, waitForRawMailAfter } from "./support/mailbox";
import { prepareScratchRoot } from "./support/list-send";
import { LIST_SEND_ADDRESS } from "./support/seed-constants";

test("ND-E1: the list mail goes once with one-click headers, and the header's POST ends the subscription", async ({
  page,
  baseURL,
  request,
}) => {
  test.setTimeout(120_000);

  // Sign up on the landing and confirm with the mailed link (real door, real store).
  const before = mailCount();
  await page.goto("/");
  await page.getByLabel("Twój adres e-mail").fill(LIST_SEND_ADDRESS);
  await page.getByRole("checkbox", { name: /Chcę otrzymywać newsletter/ }).check();
  await page.getByRole("button", { name: "Zapisz mnie" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Zgłoszenie przyjęte" })).toBeVisible();
  const confirmLink = await waitForLinkTo(LIST_SEND_ADDRESS, before, 20_000, "/newsletter/confirm");
  await page.goto(confirmLink);
  await page.getByRole("button", { name: "Potwierdź zapis" }).click();
  await expect(page.getByRole("status")).toContainText("Zapis potwierdzony");

  // The owner's edition goes out, then the list run (engine CLI on a scratch root).
  const engine = prepareScratchRoot(LIST_SEND_ADDRESS, baseURL!);
  engine.run("build-digest");
  const ownerMark = mailCount();
  engine.run("send");
  await waitForRawMailAfter(ownerMark); // the owner's own mail (to MAIL_TO), not ours
  const mark = mailCount();
  const first = engine.run("newsletter", "send");
  expect(first).toContain("sent=1");

  const listMails = mailsTo(LIST_SEND_ADDRESS, mark);
  expect(listMails).toHaveLength(1);
  const head = headers(listMails[0]!);
  const unsubscribe = head.match(/^List-Unsubscribe: <([^>]+)>/im)?.[1];
  expect(unsubscribe).toMatch(/\/api\/newsletter\/unsubscribe\?token=/);
  expect(head).toMatch(/^List-Unsubscribe-Post: List-Unsubscribe=One-Click/im);
  const pageLink = await waitForLinkTo(LIST_SEND_ADDRESS, mark, 20_000, "/newsletter/unsubscribe");
  expect(pageLink).toContain("/newsletter/unsubscribe?token=");

  // A second run: nothing new for the same edition.
  const second = engine.run("newsletter", "send");
  expect(second).toContain("held=1");
  expect(mailsTo(LIST_SEND_ADDRESS, mark)).toHaveLength(1);

  // The header's one-click POST: no Origin, no session, marker body.
  const oneClick = await request.post(unsubscribe!, {
    headers: { "content-type": "application/x-www-form-urlencoded" },
    data: "List-Unsubscribe=One-Click",
  });
  expect(oneClick.status()).toBe(200);

  // The row is gone: the sign-up mail's confirm link is now unknown.
  await page.goto(confirmLink);
  await page.getByRole("button", { name: "Potwierdź zapis" }).click();
  await expect(page).toHaveURL(/\/newsletter\/confirm\?state=invalid$/);
});
