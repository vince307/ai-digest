// Risk: e2e-offline (infrastructure, no id in test-plan.md) — no spec may reach the internet through an item
// thumbnail. `support/test.ts` answers every request to i.ytimg.com on the context with a fixed 320x180 SVG; this proves
// the fixture is active: the request is served by it (no failure, the fixture's body), never sent.
import { expect, test, THUMB_FIXTURE_SVG } from "./support/test";

test("offline-fixture: a request to the thumbnail host is answered by the fixture, never sent", async ({ page }) => {
  await page.goto("/items");
  const failed: string[] = [];
  page.on("requestfailed", (req) => {
    if (req.url().startsWith("https://i.ytimg.com/")) failed.push(req.url());
  });
  const answered = page.waitForResponse((res) => res.url().startsWith("https://i.ytimg.com/vi/offline-probe/"));
  await page.evaluate(() => {
    const img = new Image();
    img.src = "https://i.ytimg.com/vi/offline-probe/mqdefault.jpg";
  });
  const res = await answered;
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("image/svg+xml");
  expect(await res.text()).toBe(THUMB_FIXTURE_SVG);
  expect(failed).toEqual([]);
});
