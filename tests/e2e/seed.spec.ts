// Risk: portal-shell-renders — the deployed portal (Next.js standalone build) renders its first screen (the dashboard) in a
// browser with the kit's styles applied; a build that ships without `.next/static` shows an
// unstyled page while `/api/health` still answers `ok`.
// Seed for /10x-e2e: role-based locators, waits for state, read-only (creates no data, so nothing to clean up).
import { expect, test } from "@playwright/test";
import { SEED_SOURCES } from "./support/seed-constants";

test("portal root renders the dashboard shell with the kit styles and the engine's own data", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Wyloguj" })).toBeVisible();
  await expect(page).toHaveTitle("AI Digest · Reading Desk");

  const nav = page.getByRole("navigation", { name: "Główna nawigacja" });
  await expect(nav.getByRole("link", { name: "Przegląd" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Materiały" })).toHaveAttribute("href", "/items");
  await expect(nav.getByRole("link", { name: "AI Digest" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Przegląd" })).toBeVisible();

  // The kit's tokens reach the page only through the built stylesheet: without it `main` has no max width
  // and the page has no background colour.
  const main = page.getByRole("main");
  await expect(main).toHaveCSS("max-width", "1440px");
  await expect(page.locator("body")).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");

  // Data from the seeded engine root: proves the page reads the engine, not only the shell.
  await expect(main).toContainText(SEED_SOURCES.failing);
});

test("items filter form submits the chosen verdict as a URL parameter", async ({ page }) => {
  await page.goto("/items");
  await page.getByLabel("Werdykt").selectOption({ label: "Bez werdyktu" });
  await page.getByRole("button", { name: "Filtruj" }).click();
  await expect(page).toHaveURL(/\/items\?(?:[^#]*&)?verdict=none(?:&|$)/);
  await expect(page.getByRole("status").filter({ hasText: /materiał/ })).toBeVisible();
});
