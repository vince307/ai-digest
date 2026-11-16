// Risk: portal-sources (S-06; no source risk id in test-plan.md) — access side: without a session /sources sends the
// caller to the login screen and keeps the target. Project `anon` (no storageState).
import { expect, test } from "@playwright/test";

test("portal-sources: an anonymous visit to /sources redirects to the login screen with the target kept", async ({
  page,
}) => {
  await page.goto("/sources");
  await expect(page).toHaveURL(/\/login\?next=%2Fsources/);
  await expect(page.getByRole("link", { name: "Usuń" })).toHaveCount(0);
});
