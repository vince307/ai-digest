// Risk: signal-landing — the logged-out landing is a fixed dark page (whatever theme a visitor stored), its preview tabs
// are keyboard-operable, the newsletter form is live (posts JSON to the sign-up route, consent required, honeypot hidden), the beta contact is the
// tester request form (the mailto is gone), the skip link works, and the page neither overflows on a phone nor ignores reduced motion.
// Modelled on portal-landing.anon.spec.ts; role-based locators, state waits only, project `anon` (no session),
// read-only: nothing is written, so there is nothing to clean up.
// Not covered here (own tests): the token parity (globals-tokens.test.ts), the CSS scoping (landing-css.test.ts), the
// `nextTab` key table (tabs.test.ts), the import isolation (landing-imports.test.ts).
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";

const H1 = "Mniej szumu. Więcej konkretów.";
const DARK_CANVAS = "rgb(12, 13, 19)";

async function openLanding(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: H1 })).toBeVisible();
}

for (const stored of ["light", "dark"] as const) {
  test(`signal-landing: under a stored ${stored} theme the landing stays dark`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem("ai-digest-theme", value), stored);
    await openLanding(page);
    await expect(page.locator("html")).toHaveClass(new RegExp(stored));
    await expect(page.locator("html")).toHaveCSS("background-color", DARK_CANVAS);
    await expect(page.locator("body")).toHaveCSS("background-color", DARK_CANVAS);
    // The heading text is light on the dark canvas: a wrapper that lost its fixed dark scope would take the light role.
    const color = await page.getByRole("heading", { level: 1, name: H1 }).evaluate((el) => getComputedStyle(el).color);
    const [r, g, b] = color.match(/\d+/g)!.map(Number);
    expect((r! + g! + b!) / 3).toBeGreaterThan(200);
    expect(await page.evaluate(() => localStorage.getItem("ai-digest-theme"))).toBe(stored);
  });
}

test("signal-landing: the preview tabs follow the keyboard contract and keep one tab stop", async ({ page }) => {
  await openLanding(page);
  const tabs = page.getByRole("tablist", { name: "Przykładowe materiały" });
  const code = tabs.getByRole("tab", { name: "Claude Code" });
  const mcp = tabs.getByRole("tab", { name: "MCP" });
  const agents = tabs.getByRole("tab", { name: "Agenci" });
  const panel = page.getByRole("tabpanel");

  await expect(code).toHaveAttribute("aria-selected", "true");
  const firstTitle = await panel.getByRole("heading", { level: 4 }).textContent();
  await mcp.click();
  await expect(mcp).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("heading", { level: 4 })).not.toHaveText(firstTitle!);

  await code.click();
  await code.focus();
  await page.keyboard.press("ArrowRight");
  await expect(mcp).toBeFocused();
  await expect(mcp).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(agents).toBeFocused();
  await expect(agents).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(code).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(agents).toBeFocused();
  await expect(agents).toHaveAttribute("aria-selected", "true");

  await expect(tabs.locator('[role="tab"][tabindex="0"]')).toHaveCount(1);
});

test("signal-landing: the newsletter form is live, needs the consent, hides the honeypot and keeps the address out of the URL", async ({
  page,
}) => {
  await page.route("**/api/newsletter/subscribe", (route) => route.fulfill({ status: 202, body: "{}" }));
  await openLanding(page);
  const email = page.getByLabel("Twój adres e-mail");
  const submit = page.getByRole("button", { name: /Zapisz mnie/ });
  await expect(email).toBeEnabled();
  await expect(submit).toBeEnabled();
  await expect(page.getByText(/Wkrótce — zapisy/)).toHaveCount(0);
  // The honeypot is off screen and out of the tab order.
  const honeypot = page.locator('.newsletter-form input[name="website"]');
  await expect(honeypot).toHaveAttribute("tabindex", "-1");
  const box = await honeypot.boundingBox();
  expect(box === null || box.x < -1000).toBe(true);

  const bodies: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/newsletter/subscribe")) bodies.push(r.postData() ?? "");
  });
  await email.fill("ktos@example.com");
  await submit.click(); // the consent is required: the browser stops the submit
  expect(bodies).toEqual([]);
  await page.getByRole("checkbox", { name: /newsletter AI Digest/ }).check();
  await submit.click();
  await expect(page.getByRole("status").filter({ hasText: "Zgłoszenie przyjęte" })).toBeVisible();
  expect(bodies).toHaveLength(1);
  expect(JSON.parse(bodies[0]!)).toEqual({ email: "ktos@example.com", consent: true, website: "" });
  await expect(page).toHaveURL(/\/$/);
  expect(page.url()).not.toContain("ktos");
});

test("signal-landing: a routed 500 from the sign-up shows the kit error line and the landing stays up", async ({
  page,
}) => {
  await page.route("**/api/newsletter/subscribe", (route) => route.fulfill({ status: 500, body: "" }));
  await openLanding(page);
  await page.getByLabel("Twój adres e-mail").fill("ktos@example.com");
  await page.getByRole("checkbox", { name: /newsletter AI Digest/ }).check();
  await page.getByRole("button", { name: /Zapisz mnie/ }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Nie udało się wysłać zgłoszenia. Spróbuj ponownie za chwilę." }),
  ).toBeVisible();
  await expect(page.getByRole("main").getByRole("heading", { level: 1, name: H1 })).toBeVisible();
});

test("signal-landing: the beta block is the tester form, no mailto is left and Zaloguj is the only login link", async ({ page }) => {
  await openLanding(page);
  const beta = page.locator(".beta-contact");
  await expect(beta.getByRole("heading", { name: "Chcesz przetestować AI Digest?" })).toBeVisible();
  await expect(beta.getByLabel("Adres do odpowiedzi")).toBeVisible();
  await expect(beta.getByRole("button", { name: /Wyślij prośbę/ })).toBeEnabled();
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
  const login = page.getByRole("link", { name: /zaloguj/i });
  await expect(login).toHaveCount(1);
  await expect(login).toHaveAttribute("href", "/login");
});

test("signal-landing: the first Tab focuses the skip link and Enter moves to the main content", async ({ page }) => {
  await openLanding(page);
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Przejdź do treści" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

for (const width of [390, 1440]) {
  test(`signal-landing: no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openLanding(page);
    // The landing wrapper clips its own x-overflow, so the root alone cannot show a too-wide section: measure both.
    const overflow = await page.getByRole("main").evaluate((main) => {
      const root = document.documentElement;
      const wrapper = main.parentElement!;
      return {
        root: root.scrollWidth - root.clientWidth,
        wrapper: wrapper.scrollWidth - wrapper.clientWidth,
      };
    });
    expect(overflow).toEqual({ root: 0, wrapper: 0 });
  });
}

test.describe("signal-landing: motion preference", () => {
  test("smooth scrolling by default", async ({ page }) => {
    await openLanding(page);
    await expect(page.locator("html")).toHaveCSS("scroll-behavior", "smooth");
  });

  test.describe("reduced", () => {
    test.use({ reducedMotion: "reduce" });
    test("reduced motion turns smooth scrolling off", async ({ page }) => {
      await openLanding(page);
      await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
    });
  });
});
