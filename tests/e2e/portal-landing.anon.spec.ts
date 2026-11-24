// Risk: portal-landing — only a logged-out GET|HEAD of exactly "/" opens the static landing, and it carries no engine
// data; every other method and the internal /landing path stay behind the login redirect.
// Modelled on seed.spec.ts; role-based locators, state waits only, project `anon` (no session), read-only: no login
// link is requested and nothing is written, so there is nothing to clean up.
// Not covered here (own tests): the decision table in src/core/portal/gate.test.ts, the import scan in
// src/app/landing/landing-imports.test.ts.
import { expect, test } from "./support/test";
import { SEED_DAILY_REASON, SEED_FAILURE_REASON, SEED_ITEMS, SEED_SOURCES } from "./support/seed-constants";

// Next serves `private, no-cache, no-store, max-age=0, must-revalidate` (its prerender header wins over the proxy's), so
// the rule is on the tokens: private and no-store, nothing a shared cache could keep.
function expectPrivateNoStore(value: string | undefined) {
  expect(value).toMatch(/(^|,\s*)private(,|$)/);
  expect(value).toMatch(/(^|,\s*)no-store(,|$)/);
  expect(value).not.toMatch(/public|s-maxage|max-age=[1-9]/);
}

test("portal-landing: logged-out / shows the static landing without engine data and its link leads to login", async ({
  page,
}) => {
  const response = await page.goto("/?x=1");
  expectPrivateNoStore(response?.headers()["cache-control"]);
  await expect(page).toHaveURL(/\/\?x=1$/);
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Mniej szumu. Więcej konkretów." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Wyloguj" })).toHaveCount(0);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  const html = await page.content();
  const forbidden = [
    ...Object.values(SEED_SOURCES),
    SEED_ITEMS.claimedThisYear.title,
    SEED_ITEMS.postPartial.title,
    SEED_ITEMS.diacriticsTldr,
    SEED_FAILURE_REASON,
    SEED_DAILY_REASON,
  ];
  for (const value of forbidden) expect(html).not.toContain(value);

  await page.getByRole("banner").getByRole("link", { name: "Zaloguj", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Wyślij link logowania" })).toBeVisible();
});

test("portal-landing: HEAD / is open, POST / is redirected to login", async ({ request }) => {
  // No redirects followed: a HEAD redirected to /login would also end in 200.
  const head = await request.head("/", { maxRedirects: 0 });
  expect(head.status()).toBe(200);
  expectPrivateNoStore(head.headers()["cache-control"]);

  const post = await request.post("/", { maxRedirects: 0 });
  expect(post.status()).toBe(307);
  expect(post.headers()["location"]).toMatch(/\/login$/);
});

test("portal-landing: a direct GET of the internal /landing path is not open", async ({ request }) => {
  const res = await request.get("/landing", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toMatch(/\/login\?next=%2Flanding$/);
});

test("portal-landing: a stored light theme applies and the landing has no shell controls", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("ai-digest-theme", "light"));
  await page.goto("/");
  await expect(
    page.getByRole("main").getByRole("heading", { level: 1, name: "Mniej szumu. Więcej konkretów." }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/light/);
  await expect(page.getByRole("button", { name: "Wyloguj" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /motyw/i })).toHaveCount(0);
});
