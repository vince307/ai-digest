// Risk: e2e-offline (infrastructure, no id in test-plan.md) — no spec may reach the internet through an item
// thumbnail. `support/test.ts` aborts every request to i.ytimg.com on the context; this proves the fixture is active.
import { expect, test } from "./support/test";

test("offline-fixture: a request to the thumbnail host is blocked by the client, never sent", async ({ page }) => {
  await page.goto("/items");
  const failed = page.waitForEvent("requestfailed", (req) => req.url().startsWith("https://i.ytimg.com/"));
  await page.evaluate(() => {
    const img = new Image();
    img.src = "https://i.ytimg.com/vi/x/mqdefault.jpg";
  });
  const req = await failed;
  expect(req.failure()?.errorText).toContain("net::ERR_BLOCKED_BY_CLIENT");
});
