// Risk: dashboard-matches-engine — anonymous side: without a session `/` reveals none of the engine's state
// (PRD Access Control, "Wymagania jakościowe na granicy portalu"). Project `anon` (no storageState); read-only.
// Names and reasons come from support/seed-constants.ts; the engine root is seeded by project `engine-seed`.
import { expect, test } from "@playwright/test";
import { SEED_DAILY_REASON, SEED_FAILURE_REASON, SEED_SOURCES } from "./support/seed-constants";

const SECRETS = [...Object.values(SEED_SOURCES), SEED_FAILURE_REASON, SEED_DAILY_REASON];

test("dashboard-matches-engine: without a session / shows the landing and discloses no engine state", async ({
  page,
  request,
}) => {
  const raw = await request.get("/", { maxRedirects: 0 });
  expect(raw.status()).toBe(200);
  const rawBody = await raw.text();
  for (const s of SECRETS) expect(rawBody).not.toContain(s);

  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("heading", { name: "Mniej szumu. Więcej konkretów.", level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Wyloguj" })).toHaveCount(0);
  const html = await page.content();
  for (const s of SECRETS) expect(html).not.toContain(s);
});
