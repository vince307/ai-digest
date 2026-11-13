// Risk: portal-shell-renders — the deployed portal (Next.js standalone build) renders its first screen in a
// browser with the kit's styles applied; a build that ships without `.next/static` or `public/` shows an
// unstyled page or a broken mark while `/api/health` still answers `ok`.
// Seed for /10x-e2e: role-based locators, waits for state, read-only (creates no data, so nothing to clean up).
import { expect, test } from "@playwright/test";

test("portal root renders the AI Digest shell with the kit styles", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Wyloguj" })).toBeVisible();

  await expect(page).toHaveTitle("AI Digest · Reading Desk");
  const main = page.getByRole("main");
  await expect(main).toContainText("AI Digest");

  // The kit's tokens reach the page only through the built stylesheet: without it `main` is not a flex row
  // and has no background colour.
  await expect(main).toHaveCSS("display", "flex");
  await expect(main).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  // The mark is a static asset from `public/`; a missing copy leaves a broken image (naturalWidth 0).
  const mark = main.locator('img[src="/reading-desk-mark.svg"]');
  await expect(mark).toBeVisible();
  await expect.poll(() => mark.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});
