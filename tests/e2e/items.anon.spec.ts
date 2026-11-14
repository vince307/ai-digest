// Risk: items-only-after-login — without a session `/items` and an item page reveal no item data and no existence
// signal: a real item and an unknown id answer the same redirect to the login screen. Project `anon` (no storageState).
import { expect, test } from "@playwright/test";
import { SEED_ITEMS } from "./support/seed-constants";

const TITLES = [
  SEED_ITEMS.claimedThisYear.title,
  SEED_ITEMS.postPartial.title,
  SEED_ITEMS.exhausted.title,
  SEED_ITEMS.diacriticsTldr,
];

test("items-only-after-login: /items and an item page redirect to login and disclose no item", async ({
  page,
  request,
}) => {
  const seeded = `/items/${SEED_ITEMS.claimedThisYear.id}`;
  const answers = [];
  for (const path of ["/items", seeded, "/items/doesNotExist1"]) {
    const raw = await request.get(path, { maxRedirects: 0 });
    expect(raw.status(), path).toBe(307);
    expect(raw.headers()["location"], path).toContain("/login");
    const body = await raw.text();
    for (const t of TITLES) expect(body, path).not.toContain(t);
    answers.push([raw.status(), raw.headers()["location"]?.split("?")[0]]);
  }
  // Same status and target for a real and an unknown item: the redirect is no existence oracle.
  expect(answers[1]).toEqual(answers[2]);

  await page.goto(seeded);
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole("button", { name: "Wyślij link logowania" })).toBeVisible();
  const html = await page.content();
  for (const t of TITLES) expect(html).not.toContain(t);
});
