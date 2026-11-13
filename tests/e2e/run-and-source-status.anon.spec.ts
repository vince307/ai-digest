// Risk: dashboard-matches-engine — anonymous side: without a session `/` reveals none of the engine's state
// (PRD Access Control, "Wymagania jakościowe na granicy portalu"). Project `anon` (no storageState); read-only.
// Names and reasons come from support/seed-constants.ts; the engine root is seeded by project `engine-seed`.
import { expect, test } from "@playwright/test";
import { SEED_DAILY_REASON, SEED_FAILURE_REASON, SEED_SOURCES } from "./support/seed-constants";

const SECRETS = [...Object.values(SEED_SOURCES), SEED_FAILURE_REASON, SEED_DAILY_REASON];

test("dashboard-matches-engine: without a session / redirects to login and discloses no engine state", async ({
  page,
  request,
}) => {
  const raw = await request.get("/", { maxRedirects: 0 });
  expect(raw.status()).toBe(307);
  expect(raw.headers()["location"]).toContain("/login");
  const rawBody = await raw.text();
  for (const s of SECRETS) expect(rawBody).not.toContain(s);

  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Wyślij link logowania" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Wyloguj" })).toHaveCount(0);
  const html = await page.content();
  for (const s of SECRETS) expect(html).not.toContain(s);
});
