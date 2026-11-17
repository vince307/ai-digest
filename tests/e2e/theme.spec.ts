// Risk: theme-persists — the owner's theme choice (dark by default, light on request) is applied by swapping the one
// class on <html>, survives a reload without a dark frame first (the head script sets it before DOMContentLoaded), is
// operable by keyboard, and a stored value other than `light`/`dark` falls back to the default (portal-theme-refresh).
// Project `chromium` (storageState from `setup`); role-based locators, state waits, read-only (the only state is the
// context's own localStorage, which Playwright discards with the per-test context).
import { expect, test } from "@playwright/test";

const KEY = "ai-digest-theme";

test("theme-persists: the switch swaps dark for light, and a reload keeps light from the first parse", async ({
  page,
}) => {
  // Records the <html> class at DOMContentLoaded of every document this page loads.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      (window as unknown as { __themeAtDcl: string }).__themeAtDcl = document.documentElement.className;
    });
  });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveClass("dark");

  await page.getByRole("button", { name: "Motyw jasny" }).click();
  // Exactly `light`: the dark class is replaced, never kept beside it.
  await expect(html).toHaveClass("light");
  await expect(page.getByRole("button", { name: "Motyw ciemny" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Motyw jasny" })).toHaveCount(0);

  await page.reload();
  await expect(html).toHaveClass("light");
  const atDcl = await page.evaluate(() => (window as unknown as { __themeAtDcl?: string }).__themeAtDcl);
  expect(atDcl).toBe("light");
  await expect(page.getByRole("button", { name: "Motyw ciemny" })).toBeVisible();

  await page.evaluate((key) => localStorage.removeItem(key), KEY);
});

test("theme-persists: the switch works from the keyboard and keeps the focus", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveClass("dark");
  const toLight = page.getByRole("button", { name: "Motyw jasny" });
  await expect(toLight).toBeVisible();

  // Reach the switch by the page's own Tab order (brand link, the nav links, then the switch).
  for (let i = 0; i < 10 && !(await toLight.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press("Tab");
  }
  await expect(toLight).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(html).toHaveClass("light");
  const toDark = page.getByRole("button", { name: "Motyw ciemny" });
  await expect(toDark).toBeFocused();

  await page.keyboard.press("Space");
  await expect(html).toHaveClass("dark");
  await expect(page.getByRole("button", { name: "Motyw jasny" })).toBeFocused();

  await page.evaluate((key) => localStorage.removeItem(key), KEY);
});

test("theme-persists: a stored value other than light or dark gives the default dark theme", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, "purple"), KEY);
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass("dark");
  await expect(page.getByRole("button", { name: "Motyw jasny" })).toBeVisible();

  await page.evaluate((key) => localStorage.removeItem(key), KEY);
});
