// Risk: theme-persists — anonymous side: the login screen (static shell, no session) applies a stored light theme
// through the head script and shows no theme switch (portal-theme-refresh). Project `anon` (no storageState);
// role-based locators; requests no login link, so the link throttle is untouched. The only state is the context's
// own localStorage, discarded with the per-test context.
import { expect, test } from "@playwright/test";

const KEY = "ai-digest-theme";

test("theme-persists: /login in a new context with a stored light theme renders light and has no switch", async ({
  page,
}) => {
  await page.addInitScript((key) => localStorage.setItem(key, "light"), KEY);
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Wyślij link logowania" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass("light");
  await expect(page.getByRole("button", { name: /Motyw/ })).toHaveCount(0);
});

test("theme-persists: /login with no stored theme renders the default dark theme", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Wyślij link logowania" })).toBeVisible();
  await expect(page.locator("html")).toHaveClass("dark");
});
