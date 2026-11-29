// Risk: newsletter-signup NS-E4 (no test-plan risk id; slice newsletter-signup, plan Phase 6) — the owner sees only counts
// of subscribers on /settings section 07 and removes one by the typed address; an address that is not there is refused
// inline and nothing else changes. Sign-up goes through the public route with the Origin header, the confirmation through
// the mailed link. Own project `subscribers` (shared newsletter.db; counts are read as deltas). Owner session.
import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { mailCount, waitForLinkTo } from "./support/mailbox";
import { SUBSCRIBER_OWNER_ADDRESS } from "./support/seed-constants";

const tile = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator("xpath=following-sibling::p");
const confirmed = async (page: Page) => Number(await tile(page, "Potwierdzeni").innerText());

test("NS-E4: the owner removes a confirmed subscriber by address; the counts drop, an unknown address is refused", async ({
  page,
  baseURL,
}) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 2, name: "Subskrybenci" })).toBeVisible();
  const start = await confirmed(page);

  const before = mailCount();
  const signup = await page.request.post("/api/newsletter/subscribe", {
    headers: { "content-type": "application/json", origin: baseURL! },
    data: JSON.stringify({ email: SUBSCRIBER_OWNER_ADDRESS, consent: true, website: "" }),
  });
  expect(signup.status()).toBe(202);
  const link = await waitForLinkTo(SUBSCRIBER_OWNER_ADDRESS, before, 20_000, "/newsletter/confirm");
  await page.goto(link);
  await page.getByRole("button", { name: "Potwierdź zapis" }).click();
  await expect(page.getByRole("status")).toContainText("Zapis potwierdzony");

  await page.goto("/settings");
  await expect(tile(page, "Potwierdzeni")).toHaveText(String(start + 1));

  const field = page.getByLabel("Adres do usunięcia");
  await field.fill(SUBSCRIBER_OWNER_ADDRESS);
  await page.getByRole("button", { name: "Usuń", exact: true }).click();
  await page.getByRole("button", { name: "Usuń bezpowrotnie" }).click();
  await expect(page.getByRole("alertdialog")).toBeHidden();
  await expect(tile(page, "Potwierdzeni")).toHaveText(String(start));

  // The same address again: refused inline, the counts stay.
  await field.fill(SUBSCRIBER_OWNER_ADDRESS);
  await page.getByRole("button", { name: "Usuń", exact: true }).click();
  await page.getByRole("button", { name: "Usuń bezpowrotnie" }).click();
  await expect(page.getByRole("alert")).toHaveText("Nie ma takiego subskrybenta.");
  await page.getByRole("button", { name: "Anuluj" }).click();
  await expect(tile(page, "Potwierdzeni")).toHaveText(String(start));
});
