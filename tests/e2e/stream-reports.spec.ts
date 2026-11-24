// Risk: portal-error-alarms (OB-234 stream cut, OB-240 reason=cut). A chat answer whose SSE stream closes without an end
// frame is a cut connection, not a client bug: the chat shows its existing interrupted sentence, keeps the text received and
// reports exactly `kind=stream reason=cut`. The route is fulfilled on the network layer (meta + one delta, no end frame), so
// no turn runs and nothing is written to the engine. Signed-in session (project `chromium`).
import { expect, test } from "./support/test";
import { SEED_ITEMS } from "./support/seed-constants";
import { isErrorReport } from "./support/reports";
import { clearChatPause } from "./support/chat-state";

test("portal-error-alarms: a chat stream that ends without an end frame reports stream cut", async ({ page }) => {
  // item-chat's limit case leaves the chat-wide pause in the shared root; a paused chat disables „Wyślij”.
  clearChatPause();
  const frame = (event: string, data: object) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  await page.route("**/api/items/*/chat", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 200,
          headers: { "content-type": "text/event-stream", "cache-control": "no-store" },
          body: frame("meta", { threadId: 1, turnId: "e2e-cut" }) + frame("delta", { text: "Odpowiedź urwana w pół" }),
        })
      : route.fallback(),
  );
  await page.goto(`/items/${SEED_ITEMS.claimedThisYear.id}`);
  const pane = page.getByRole("region", { name: "Rozmowa" });
  await pane.getByLabel("Twoje pytanie").fill(`E2E cut ${Date.now()}`);
  const report = page.waitForRequest((r) => isErrorReport(r));
  await pane.getByRole("button", { name: "Wyślij" }).click();
  await expect(pane.getByText("Połączenie przerwane.").first()).toBeVisible();
  const body = (await report).postDataJSON();
  expect(body).toMatchObject({ kind: "stream", reason: "cut" });
  expect(body).not.toHaveProperty("error");
});
