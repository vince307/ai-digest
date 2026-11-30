// Risk: tester-request-form TR-E1…TR-E3 (no test-plan risk id; slice tester-request-form, plan Phase 4) — a logged-out
// visitor asks for tester access on the landing: the request reaches the owner's inbox with Reply-To the visitor,
// a failed send shows the error line (not the error boundary), and the open route refuses what it must (honeypot sends
// nothing, a wrong Origin is 403, a GET stays behind the gate). Public flow, no session; mail only through the SMTP sink.
// Modelled on newsletter.anon.spec.ts. Project `anon`. Budget: one valid request (the window allows 5 per hour per process).
import { expect, test } from "./support/test";
import { headers, mailCount, mailsTo, subjectOf, waitForMailAfter, waitForRawMailAfter } from "./support/mailbox";

const INBOX = "hello@ariom.cloud";
const FLOW_ADDRESS = "tester-flow@example.org";
const NOTE = "I use Claude Code daily and would like to try the digest.";

const form = (page: import("@playwright/test").Page) => page.locator(".beta-contact");
const statusLine = (page: import("@playwright/test").Page, text: string) =>
  form(page).getByRole("status").filter({ hasText: text });

test.describe.serial("tester-request-form: the public request", () => {
  test("TR-E1: the landing form shows the sent line and the owner's inbox gets one mail with Reply-To the visitor", async ({
    page,
  }) => {
    const before = mailCount();
    await page.goto("/");
    const box = form(page);
    await box.getByLabel("Adres do odpowiedzi").fill(FLOW_ADDRESS);
    await box.getByLabel("Kilka słów o sobie (opcjonalnie)").fill(NOTE);
    await box.getByRole("checkbox", { name: /Zgadzam się/ }).check();
    await box.getByRole("button", { name: /Wyślij prośbę/ }).click();
    await expect(statusLine(page, "Prośba wysłana")).toBeVisible();

    const raw = await waitForRawMailAfter(before);
    const head = headers(raw);
    expect(head).toMatch(new RegExp(`^To: .*${INBOX}`, "im"));
    expect(head).toMatch(new RegExp(`^Reply-To: .*${FLOW_ADDRESS}`, "im"));
    // Folded encoded words come back with a stray space inside a multi-byte split, so compare without whitespace.
    expect(subjectOf(head).replace(/\s/g, "")).toBe("AIDigest—zgłoszeniedotestów");
    expect(await waitForMailAfter(before)).toContain(NOTE);
    expect(mailsTo(INBOX, before)).toHaveLength(1);
    // The form is reset after a sent request.
    await expect(box.getByLabel("Adres do odpowiedzi")).toHaveValue("");
  });

  test("TR-E2: a failed send shows the error line naming the inbox, not the error boundary, and no mail", async ({
    page,
  }) => {
    const before = mailCount();
    let mode: "502" | "abort" = "502";
    await page.route("**/api/tester-request", (route) =>
      mode === "502" ? route.fulfill({ status: 502, body: "" }) : route.abort("failed"),
    );
    await page.goto("/");
    const box = form(page);
    for (const next of ["502", "abort"] as const) {
      mode = next;
      await box.getByLabel("Adres do odpowiedzi").fill(`tester-${next}@example.org`);
      await box.getByRole("checkbox", { name: /Zgadzam się/ }).check();
      await box.getByRole("button", { name: /Wyślij prośbę/ }).click();
      await expect(statusLine(page, "Nie udało się wysłać prośby")).toContainText(INBOX);
      await expect(box.getByRole("button", { name: /Wyślij prośbę/ })).toBeEnabled();
    }
    // The landing is still the landing: its own error boundary did not take over.
    await expect(page.getByRole("link", { name: "Zaloguj" }).first()).toBeVisible();
    expect(mailCount()).toBe(before);
  });

  test("TR-E3: the open route sends nothing for a filled honeypot, refuses a wrong Origin and keeps GET gated", async ({
    page,
    baseURL,
  }) => {
    const before = mailCount();
    const body = (website: string) =>
      JSON.stringify({ email: "tester-bot@example.org", note: "", consent: true, website });
    const json = { "content-type": "application/json" };

    // The answer comes after the (synchronous) send, so a mail would already be in the box when it returns.
    const bot = await page.request.post("/api/tester-request", {
      headers: { ...json, origin: baseURL! },
      data: body("http://spam.example"),
    });
    expect(bot.status()).toBe(202);
    expect(mailCount()).toBe(before);

    const foreign = await page.request.post("/api/tester-request", {
      headers: { ...json, origin: "https://evil.example" },
      data: body(""),
    });
    expect(foreign.status()).toBe(403);
    expect(mailCount()).toBe(before);

    const get = await page.request.get("/api/tester-request", { maxRedirects: 0 });
    expect(get.status()).toBe(401);
  });
});
