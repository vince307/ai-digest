// Risk: settings-gate (S-07 S07-E4; no id in test-plan.md) — /settings edits the prompts and filters the nightly run
// reads, so without a session the page sends the caller to the login screen keeping the target and the preview route
// answers 401 with no model call. Project `anon` (no storageState).
import { expect, test } from "./support/test";

test("settings-gate: an anonymous visit to /settings redirects to login with the target kept and shows no editor", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login\?next=%2Fsettings/);
  await expect(page.getByLabel("Treść promptu")).toHaveCount(0);
});

test("settings-gate: an anonymous POST to the preview route is answered 401", async ({ request }) => {
  const res = await request.post("/api/settings/preview", {
    data: { kind: "summarise", itemId: "e2eVidClaim01", text: "x", model: "claude-opus-5-5" },
  });
  expect(res.status()).toBe(401);
});

test("settings-gate: an anonymous Server Action POST to /settings is redirected to login before any action runs", async ({
  request,
}) => {
  // No mail count here: the anonymous caller chooses no recipient, so a count of the shared sink (other workers send
  // mail in parallel) attributes nothing. The proxy answering with a redirect before the action runs is the proof.
  const res = await request.post("/settings", {
    headers: { "Next-Action": "0".repeat(40), "Content-Type": "text/plain;charset=UTF-8" },
    data: "[]",
    maxRedirects: 0,
  });
  expect(res.status(), "the proxy answers before any action runs").toBeGreaterThanOrEqual(300);
  expect(res.status()).toBeLessThan(400);
  expect(res.headers()["location"] ?? "").toMatch(/\/login\?next=/);
});
