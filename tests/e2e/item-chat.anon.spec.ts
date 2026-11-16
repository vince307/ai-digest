// Risk: item-chat-turns (access side) — without a session the chat route answers 401 and the item page sends the
// caller to the login screen; no model turn can be started anonymously. Project `anon` (no storageState).
import { expect, test } from "@playwright/test";
import { SEED_ITEMS } from "./support/seed-constants";

test("item-chat-turns: an anonymous POST to the chat route answers 401 and the item page redirects to login", async ({
  page,
  request,
}) => {
  const id = SEED_ITEMS.claimedThisYear.id;
  const res = await request.post(`/api/items/${id}/chat`, {
    data: { question: "E2E anon" },
    maxRedirects: 0,
  });
  expect(res.status()).toBe(401);
  expect(await res.text()).not.toContain("event:");
  await page.goto(`/items/${id}`);
  await expect(page).toHaveURL(/\/login/);
});
