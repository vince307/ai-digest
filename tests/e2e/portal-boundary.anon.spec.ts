// Risk: portal-boundary — without a session the portal discloses no content or state; the e-mailed login link is
// one-time; guessing gains nothing (PRD prd-v2 § Constraints, "Wymagania jakościowe na granicy portalu").
// test-plan.md covers phase 1 only, so the risk has no numeric id. Modelled on seed.spec.ts; role-based locators,
// state waits only. Project `anon` (no storageState). Link requests: 2 here (throttle 3 per 15 min, setup uses 1).
// Not covered here (own tests): token hashing/expiry/throttle in src/core/db/portal-auth.test.ts, src/core/portal/login.test.ts.
import { expect, test } from "@playwright/test";
import { SEED_ITEMS } from "./support/seed-constants";
import { mailCount, waitForLinkAfter } from "./support/mailbox";

test("portal-boundary: a deep path without a session shows the login screen and the API answers 401", async ({
  page,
  request,
}) => {
  await page.goto("/anything?x=1");
  await expect(page).toHaveURL(/\/login\?next=%2Fanything%3Fx%3D1$/);
  await expect(page.getByRole("button", { name: "Wyślij link logowania" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Wyloguj" })).toHaveCount(0);

  const res = await request.get("/api/anything");
  expect(res.status()).toBe(401);
});

test("portal-boundary: the item list without a session shows the login screen and no item", async ({ page }) => {
  await page.goto("/items");
  await expect(page).toHaveURL(/\/login\?next=%2Fitems$/);
  await expect(page.getByRole("button", { name: "Wyślij link logowania" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText(SEED_ITEMS.claimedThisYear.title);
  await expect(page.getByRole("heading", { name: "Materiały" })).toHaveCount(0);
});

// The login links come from one mailbox and a new request invalidates the older link, so these run one after another.
test.describe.configure({ mode: "serial" });

test.describe("one-time link", () => {
  test("portal-boundary: a link logs in once, lands on next, and logout ends the session", async ({
    page,
    browser,
  }) => {
    await page.goto("/anything?x=1");
    // The hidden next field streams in behind a Suspense fallback; wait for the real value (no role for a hidden input).
    // Until the swap the fallback input is still in the form, so wait for it to be gone.
    const nextField = page.locator('input[name="next"]');
    await expect(nextField).toHaveCount(1);
    await expect(nextField).toHaveValue("/anything?x=1");
    const before = mailCount();
    await page.getByRole("button", { name: "Wyślij link logowania" }).click();
    await expect(page.getByRole("status")).toContainText("link jest już w drodze");
    const link = await waitForLinkAfter(before);

    // Opening the link alone consumes nothing; confirming does.
    await page.goto(link);
    await page.getByRole("button", { name: "Zaloguj" }).click();
    await expect(page).toHaveURL(/\/anything\?x=1$/);

    // The same link a second time is dead.
    await page.goto(link);
    await page.getByRole("button", { name: "Zaloguj" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "nieważny" })).toBeVisible();

    // Sign out; the cookie value captured before is worthless afterwards.
    const stale = (await page.context().cookies()).find((c) => c.httpOnly);
    expect(stale).toBeDefined();
    await page.goto("/");
    await page.getByRole("button", { name: "Wyloguj" }).click();
    await expect(page).toHaveURL(/\/login$/);

    const fresh = await browser.newContext();
    await fresh.addCookies([stale!]);
    const replay = await fresh.newPage();
    await replay.goto(new URL("/", page.url()).toString());
    await expect(replay).toHaveURL(/\/$/);
    await expect(replay.getByRole("heading", { name: "Mniej szumu. Więcej konkretów.", level: 1 })).toBeVisible();
    await expect(replay.getByRole("button", { name: "Wyloguj" })).toHaveCount(0);
    await expect(replay.getByRole("heading", { name: "Przegląd" })).toHaveCount(0);
    await fresh.close();
  });

  test("portal-boundary: a verify link with an external next never leaves the portal", async ({ page }) => {
    await page.goto("/login");
    const before = mailCount();
    await page.getByRole("button", { name: "Wyślij link logowania" }).click();
    await expect(page.getByRole("status")).toContainText("link jest już w drodze");
    const link = await waitForLinkAfter(before);

    // A protocol-relative next, then a dot-segment one (`/.//example.com` resolves to `//example.com`); one link, so the
    // first only opens the confirm page and the second confirms. Neither may leave the portal (follow-up #7).
    await page.goto(`${link}&next=//example.com`);
    await expect(page.getByRole("button", { name: "Zaloguj" })).toBeVisible();
    expect(new URL(page.url()).origin).toBe(new URL(link).origin);
    await page.goto(`${link}&next=/.//example.com`);
    await page.getByRole("button", { name: "Zaloguj" }).click();
    await expect(page.getByRole("button", { name: "Wyloguj" })).toBeVisible();
    const landed = new URL(page.url());
    expect(landed.origin).toBe(new URL(link).origin);
    expect(landed.pathname).toBe("/");
  });
});
