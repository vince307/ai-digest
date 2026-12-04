// Risk: demo-account DA-E1…DA-E3 (no test-plan risk id; slice demo-account, plan Phase 3) — a logged-out visitor sees the
// „Wypróbuj demo” block on the landing only because the door is open (playwright.config.ts sets PORTAL_DEMO=1), a
// consent-less submit is refused in the browser and sends nothing, and the real request mails one link to the typed
// address. The proxy lets exactly `GET|HEAD|POST /api/demo/request` through (a 401 here would mean the pair is not open).
// Public flow, no session; mail only through the SMTP sink. Project `anon`. Budget: one valid request (the durable
// limits are 3 per address and 10 links per day in the shared E2E root).
import { expect, test } from "./support/test";
import { mailCount, waitForLinkAfter } from "./support/mailbox";

const ADDRESS = "demo-entry-flow@example.org";

const block = (page: import("@playwright/test").Page) => page.locator(".demo-block");

test.describe.serial("demo-account: the public demo entry", () => {
  test("DA-E1: with the door open the landing shows „Wypróbuj demo”, and the door answers open on GET", async ({ page, request }) => {
    const open = await request.get("/api/demo/request");
    expect(open.status()).toBe(200);
    expect(await open.json()).toEqual({ open: true });
    expect(open.headers()["cache-control"]).toBe("private, no-store");
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Wypróbuj demo" })).toBeVisible();
    await expect(block(page).getByLabel("Adres do linku demo")).toBeVisible();
  });

  test("DA-E2: a submit with no consent is refused in the browser and no mail leaves", async ({ page }) => {
    const before = mailCount();
    let posts = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/api/demo/request")) posts += 1;
    });
    await page.goto("/");
    const box = block(page);
    await box.getByLabel("Adres do linku demo").fill("demo-no-consent@example.org");
    await box.getByRole("button", { name: /Wyślij link do demo/ }).click();
    await expect(box.getByRole("checkbox", { name: /Zgadzam się/ })).toBeFocused();
    expect(posts).toBe(0);
    expect(mailCount()).toBe(before);
    // The door refuses the same request when it is sent by hand: 400, nothing written, nothing mailed.
    const res = await page.request.post("/api/demo/request", {
      headers: { "content-type": "application/json", origin: new URL(page.url()).origin },
      data: { email: "demo-no-consent@example.org", consent: false, website: "" },
    });
    expect(res.status()).toBe(400);
    expect(mailCount()).toBe(before);
  });

  test("DA-E3: a valid request shows the sent line and mails one link to the typed address", async ({ page }) => {
    const before = mailCount();
    await page.goto("/");
    const box = block(page);
    await box.getByLabel("Adres do linku demo").fill(ADDRESS);
    await box.getByRole("checkbox", { name: /Zgadzam się/ }).check();
    await box.getByRole("button", { name: /Wyślij link do demo/ }).click();
    await expect(box.getByRole("status").filter({ hasText: "Sprawdź skrzynkę" })).toBeVisible();
    const link = await waitForLinkAfter(before);
    expect(link).toContain("/login/verify?token=");
    await expect(box.getByLabel("Adres do linku demo")).toHaveValue("");
  });
});
