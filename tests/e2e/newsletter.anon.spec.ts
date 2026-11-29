// Risk: newsletter-signup NS-E1…NS-E3 (no test-plan risk id; slice newsletter-signup, plan Phase 6) — a logged-out visitor
// signs up on the landing, the mail carries both links, a GET of a mailed link changes nothing (a mail scanner or a
// preview must not confirm or unsubscribe), only the button does, a repeat sign-up sends no second mail, and the pages
// answer private/no-store + no-referrer. Public flow, no session; mail only through the test SMTP sink.
// Modelled on guest-access.spec.ts (one serial chain, mailbox by To:) and newsletter-door.anon.spec.ts. Project `anon`.
import { expect, test } from "./support/test";
import { mailCount, mailsTo, waitForLinkTo } from "./support/mailbox";
import { SUBSCRIBER_FLOW_ADDRESS, SUBSCRIBER_SENTINEL_ADDRESS } from "./support/seed-constants";

test.describe.serial("newsletter-signup: the public flow", () => {
  let confirmLink = "";
  let unsubscribeLink = "";

  test("NS-E1: the landing sign-up shows the sent line, the mail carries both links, a repeat sign-up sends nothing", async ({
    page,
    baseURL,
  }) => {
    const before = mailCount();
    await page.goto("/");
    await page.getByLabel("Twój adres e-mail").fill(SUBSCRIBER_FLOW_ADDRESS);
    await page.getByRole("checkbox", { name: /Chcę otrzymywać newsletter/ }).check();
    await page.getByRole("button", { name: "Zapisz mnie" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Zgłoszenie przyjęte" })).toBeVisible();

    confirmLink = await waitForLinkTo(SUBSCRIBER_FLOW_ADDRESS, before, 20_000, "/newsletter/confirm");
    unsubscribeLink = await waitForLinkTo(SUBSCRIBER_FLOW_ADDRESS, before, 20_000, "/newsletter/unsubscribe");
    expect(mailsTo(SUBSCRIBER_FLOW_ADDRESS, before)).toHaveLength(1);

    // The same address again: the same sent line (no enumeration) and still the one mail (quiet window).
    await page.getByLabel("Twój adres e-mail").fill(SUBSCRIBER_FLOW_ADDRESS);
    await page.getByRole("checkbox", { name: /Chcę otrzymywać newsletter/ }).check();
    await page.getByRole("button", { name: "Zapisz mnie" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Zgłoszenie przyjęte" })).toBeVisible();
    // Mails leave after the answer, so "no second mail" cannot be read at once: a later sign-up of another address is
    // the marker. Once its mail is in the box the repeat's mail (sent before it) would be there too.
    const marker = mailCount();
    const sentinel = await page.request.post("/api/newsletter/subscribe", {
      headers: { "content-type": "application/json", origin: baseURL! },
      data: JSON.stringify({ email: SUBSCRIBER_SENTINEL_ADDRESS, consent: true, website: "" }),
    });
    expect(sentinel.status()).toBe(202);
    await waitForLinkTo(SUBSCRIBER_SENTINEL_ADDRESS, marker, 20_000, "/newsletter/confirm");
    expect(mailsTo(SUBSCRIBER_FLOW_ADDRESS, before)).toHaveLength(1);
  });

  test("NS-E2: opening the confirm link changes nothing, the button confirms, an unknown token is refused", async ({
    page,
  }) => {
    const response = await page.goto(confirmLink);
    expect(response?.headers()["cache-control"]).toMatch(/private/);
    expect(response?.headers()["cache-control"]).toMatch(/no-store/);
    expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
    const button = page.getByRole("button", { name: "Potwierdź zapis" });
    await expect(button).toBeVisible();
    await page.reload();
    await expect(button).toBeVisible(); // a GET (even twice) confirmed nothing

    await button.click();
    await expect(page).toHaveURL(/\/newsletter\/confirm\?state=ok$/);
    await expect(page.getByRole("status")).toContainText("Zapis potwierdzony");

    await page.goto("/newsletter/confirm?token=zz-unknown-token");
    await page.getByRole("button", { name: "Potwierdź zapis" }).click();
    await expect(page.getByRole("status")).toContainText("wygasł albo jest nieznany");
  });

  test("NS-E3: the unsubscribe link needs its button and a used link ends on the same done page", async ({ page }) => {
    const response = await page.goto(unsubscribeLink);
    expect(response?.headers()["cache-control"]).toMatch(/no-store/);
    expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
    await expect(page.getByRole("button", { name: "Wypisz mnie" })).toBeVisible();
    await page.getByRole("button", { name: "Wypisz mnie" }).click();
    await expect(page.getByRole("status")).toContainText("Adres usunięty");

    await page.goto(unsubscribeLink);
    await page.getByRole("button", { name: "Wypisz mnie" }).click();
    await expect(page.getByRole("status")).toContainText("Adres usunięty");
  });
});
