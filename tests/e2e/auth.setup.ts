// Logs in through the product once per run (request a link, follow the mailed link, confirm) and saves storageState.
import { expect, test as setup } from "@playwright/test";
import { mailCount, waitForLinkAfter } from "./support/mailbox";

setup("owner logs in with the mailed link", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Mniej szumu. Więcej konkretów.", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Zaloguj" }).click();
  await expect(page).toHaveURL(/\/login$/);
  const before = mailCount();
  await page.getByRole("button", { name: "Wyślij link logowania" }).click();
  await expect(page.getByRole("status")).toContainText("link jest już w drodze");
  const link = await waitForLinkAfter(before);
  await page.goto(link);
  await page.getByRole("button", { name: "Zaloguj" }).click();
  await expect(page.getByRole("button", { name: "Wyloguj" })).toBeVisible();
  await page.context().storageState({ path: "playwright/.auth/owner.json" });
});
