// Risk: team-summary-share (S-05; no id in test-plan.md, nearest are #5 "transcript is data" and #7 "no secrets shown").
// Access side: without a session the share page sends the caller to the login screen and the share route answers 401;
// no generation (a model call) can be started anonymously. Project `anon` (no storageState).
import { expect, test } from "@playwright/test";
import { SEED_ITEMS } from "./support/seed-constants";

test("team-summary-share: an anonymous POST to the share route answers 401 and the share page redirects to login", async ({
  page,
  request,
}) => {
  const id = SEED_ITEMS.claimedThisYear.id;
  const res = await request.post(`/api/items/${id}/share`, {
    data: { threadId: 1, language: "en" },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(401);
  expect(await res.text()).not.toContain("event:");
  await page.goto(`/items/${id}/share?thread=1`);
  await expect(page).toHaveURL(/\/login\?next=/);
});
