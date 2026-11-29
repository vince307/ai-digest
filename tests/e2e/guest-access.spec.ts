// Risk: guest-access GA-E1…GA-E5 (no test-plan risk id; slice guest-access, plan Phase 7) — an invited guest gets a
// read-only door: the owner invites on /guests, the guest activates through the mailed link, sees only „Materiały" and
// an item page without chat, is refused on every owner surface, logs in again by the typed address (neutral reply, mail
// only to a real guest) and loses access the moment the owner disables them. Mail only through the test SMTP sink.
// Modelled on auth.setup.ts and settings.spec.ts; one serial chain because every step builds on the guest row.
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test, THUMB_FIXTURE_SVG } from "./support/test";
import { mailCount, mailsTo, waitForLinkTo } from "./support/mailbox";
import { toast } from "./support/toast";
import { SEED_GUEST_ADDRESS, SEED_ITEMS, SEED_UNKNOWN_ADDRESS } from "./support/seed-constants";

const ITEM = SEED_ITEMS.claimedThisYear.id;

let guest: BrowserContext;

const guestRow = (page: Page) => page.getByRole("listitem").filter({ hasText: SEED_GUEST_ADDRESS });

/** A context with no owner cookie that answers the thumbnail host itself (a hand-made context bypasses the fixture). */
async function freshContext(browser: import("@playwright/test").Browser, baseURL: string): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  await ctx.route("https://i.ytimg.com/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: THUMB_FIXTURE_SVG }),
  );
  return ctx;
}

test.describe.serial("guest-access", () => {
  test.beforeAll(async ({ browser }, info) => {
    guest = await freshContext(browser, String(info.project.use.baseURL));
  });
  test.afterAll(async () => {
    await guest.close();
  });

  let inviteMailsBefore = 0;
  let inviteLink = "";

  test("GA-E1: the owner invites a guest on /guests and the row shows „zaproszony”", async ({ page }) => {
    await page.goto("/guests");
    await expect(page.getByRole("heading", { level: 2, name: "Goście" })).toBeVisible();
    inviteMailsBefore = mailCount();
    await page.getByLabel("Adres gościa").fill(SEED_GUEST_ADDRESS);
    await page.getByRole("button", { name: "Zaproś" }).click();
    await expect(toast(page)).toHaveText("Zaproszenie wysłane.");
    await expect(guestRow(page)).toContainText("zaproszony");
    inviteLink = await waitForLinkTo(SEED_GUEST_ADDRESS, inviteMailsBefore);
    expect(inviteLink).toContain("/login/verify?token=");
  });

  test("GA-E2: the guest activates through the mailed link, sees only „Materiały” and an item page without chat", async ({
    page,
  }) => {
    const guestPage = await guest.newPage();
    await guestPage.goto(inviteLink);
    await guestPage.getByRole("button", { name: "Zaloguj" }).click();
    // A guest's confirm defaults to /items (impl-review), so the address bar reads the list the guest sees.
    await expect(guestPage).toHaveURL(/\/items$/);
    await expect(guestPage.getByRole("heading", { level: 1, name: "Materiały" })).toBeVisible();
    const nav = guestPage.getByRole("navigation", { name: "Główna nawigacja" });
    // The page's Suspense fallback has the same heading and a shell with no nav links (role null): wait for the guest's
    // link first, then count every nav link but the brand, so the count never reads the fallback.
    await expect(nav.getByRole("link", { name: "Materiały" })).toBeVisible();
    await expect(nav.getByRole("link").filter({ hasNotText: "AI Digest" })).toHaveCount(1);
    await guestPage.goto(`/items/${ITEM}`);
    await expect(guestPage.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(guestPage.getByRole("heading", { name: "Rozmowa" })).toHaveCount(0);
    // item-chat-below: no jump to a pane the guest does not have.
    await expect(guestPage.getByRole("link", { name: "Rozmowa" })).toHaveCount(0);
    await guestPage.close();

    await page.goto("/guests");
    await expect(guestRow(page)).toContainText("aktywny");
    await expect(guestRow(page)).toContainText("aktywny od");
  });

  test("GA-E3: a guest is sent back to /items from every owner page and the chat route answers 403", async () => {
    const guestPage = await guest.newPage();
    for (const path of ["/", "/sources", "/settings", "/guests", `/items/${ITEM}/share`]) {
      await guestPage.goto(path);
      await expect(guestPage, `guest on ${path}`).toHaveURL(/\/items(\?.*)?$/);
    }
    await guestPage.close();
    const res = await guest.request.post(`/api/items/${ITEM}/chat`, { data: { question: "Czy mogę?" } });
    expect(res.status()).toBe(403);
  });

  test("GA-E4: a logged-out guest types the address and gets the neutral reply and a mail; an unknown address gets the same reply and no mail", async ({
    browser,
  }, info) => {
    const anon = await freshContext(browser, String(info.project.use.baseURL));
    const page = await anon.newPage();
    const reply = "link jest już w drodze";
    const before = mailCount();

    await page.goto("/login");
    await page.getByLabel("Adres e-mail (dla gości)").fill(SEED_UNKNOWN_ADDRESS);
    await page.getByRole("button", { name: "Wyślij link logowania" }).click();
    await expect(page.getByRole("status")).toContainText(reply);

    await page.goto("/login");
    await page.getByLabel("Adres e-mail (dla gości)").fill(SEED_GUEST_ADDRESS);
    await page.getByRole("button", { name: "Wyślij link logowania" }).click();
    await expect(page.getByRole("status")).toContainText(reply);

    const link = await waitForLinkTo(SEED_GUEST_ADDRESS, before);
    expect(link).toContain("/login/verify?token=");
    // The known address's mail arrived after the unknown one was requested: nothing was sent to the unknown address.
    expect(mailsTo(SEED_UNKNOWN_ADDRESS, before)).toHaveLength(0);
    await anon.close();
  });

  test("GA-E5: disabling ends the guest's access at once; re-enable and remove take the row away", async ({ page }) => {
    await page.goto("/guests");
    await guestRow(page).getByRole("button", { name: "Wyłącz" }).click();
    // The keyed button unmounts when the row re-renders: the toast proves the result was settled before that.
    await expect(toast(page)).toHaveText("Gość wyłączony.");
    await expect(guestRow(page)).toContainText("wyłączony");

    const guestPage = await guest.newPage();
    await guestPage.goto("/items");
    await expect(guestPage).toHaveURL(/\/login/);
    await guestPage.close();

    await guestRow(page).getByRole("button", { name: "Włącz" }).click();
    await expect(toast(page)).toHaveText("Gość włączony.");
    await expect(guestRow(page)).not.toContainText("wyłączony");

    await guestRow(page).getByRole("button", { name: "Usuń" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Usuń bezpowrotnie" }).click();
    await expect(guestRow(page)).toHaveCount(0);
  });
});
