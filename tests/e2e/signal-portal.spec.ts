// Risks of the Signal portal restyle (signal-portal, phase 6) — what only a rendered page shows: the 400 px shell keeps
// „Wyloguj”, the theme switch, the links and the skip link on screen without horizontal overflow; the filter fields
// fold only after hydration (the first server render stays open, so the GET form works without JavaScript); a filter
// chip removes exactly its own filter; the row thumbnail falls back to its icon; the overview's watch number equals
// the list its button opens. Modelled on seed.spec.ts / items.spec.ts: storageState login (project `chromium`),
// role-based locators, state waits, read-only (nothing to clean up). Every test keeps off the internet.
import { expect, test, type Page, type Route } from "@playwright/test";
import { SEED_ITEMS } from "./support/seed-constants";

test.beforeEach(async ({ page }) => {
  await page.route("https://i.ytimg.com/**", (route) => route.abort());
});

const MOBILE = { width: 400, height: 800 };

async function inViewport(page: Page, locator: ReturnType<Page["getByRole"]>) {
  await expect(locator).toBeVisible();
  await expect(locator).toBeInViewport({ ratio: 1 });
}

async function noHorizontalOverflow(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    client: document.documentElement.clientWidth,
  }));
  expect(scroll).toBeLessThanOrEqual(client);
}

test("signal-portal-shell-400: at 400 px „Wyloguj”, the theme switch and the links stay on screen, nothing overflows sideways", async ({
  page,
}) => {
  await page.setViewportSize(MOBILE);
  for (const path of ["/", "/items", `/items/${SEED_ITEMS.claimedThisYear.id}`]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    await inViewport(page, page.getByRole("button", { name: "Wyloguj" }));
    await inViewport(page, page.getByRole("button", { name: /^Motyw (jasny|ciemny)$/ }));
    await noHorizontalOverflow(page);
  }
  // The links sit in one scrolling row: each one is reachable (visible and clickable).
  const nav = page.getByRole("navigation", { name: "Główna nawigacja" });
  await page.goto("/");
  for (const name of ["Przegląd", "Materiały", "Źródła", "Ustawienia"]) {
    await expect(nav.getByRole("link", { name })).toBeVisible();
  }
  await nav.getByRole("link", { name: "Materiały" }).click();
  await expect(page).toHaveURL(/\/items$/);
  // The first Tab lands on the skip link.
  await page.goto("/items");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Przejdź do treści" })).toBeFocused();
});

test("signal-portal-filters-fold: at 400 px the fields fold after hydration and „Filtry” opens them; the server render stays open for the plain GET form", async ({
  page,
}) => {
  await page.setViewportSize(MOBILE);
  await page.goto("/items");
  const toggle = page.getByRole("button", { name: "Filtry" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Werdykt")).toBeHidden();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByLabel("Werdykt")).toBeVisible();

  // No JavaScript: the first server render is the open one, so the plain GET form is usable before hydration. Read the
  // raw response (the streamed body of the page): the button reports "expanded" and the field wrapper carries no fold class.
  const html = await (await page.request.get("/items")).text();
  expect(html).toMatch(/aria-expanded="true"[^>]*aria-controls="items-filter-fields"/);
  expect(html).not.toMatch(/id="items-filter-fields"[^>]*max-narrow:hidden/);
  expect(html).toMatch(/<form[^>]*action="\/items"/);
});

test("signal-portal-chips: a filter chip removes its own filter and keeps the other", async ({ page }) => {
  await page.goto("/items");
  const filters = page.getByRole("search", { name: "Filtry materiałów" });
  await filters.getByLabel("Werdykt").selectOption("watch");
  await filters.getByLabel("Tag").selectOption(SEED_ITEMS.tagA);
  await filters.getByRole("button", { name: "Filtruj" }).click();
  await expect(page).toHaveURL(/verdict=watch/);
  const chips = page.getByRole("list", { name: "Zastosowane filtry" }).getByRole("listitem");
  await expect(chips).toHaveCount(2);

  await page.getByRole("link", { name: `Usuń: ${SEED_ITEMS.tagA}` }).click();
  // Wait for the navigation first: the old URL also carries verdict=watch.
  await expect(page).not.toHaveURL(/tag=/);
  await expect(page).toHaveURL(/verdict=watch/);
  await expect(chips).toHaveCount(1);
  await expect(filters.getByLabel("Werdykt")).toHaveValue("watch");
  await expect(filters.getByLabel("Tag")).toHaveValue("");
});

test("signal-portal-thumbnail: a video row keeps its icon under a decorative no-referrer img and falls back to the icon alone when the image fails; a blog row has no img", async ({
  page,
}) => {
  // Hold the thumbnail request open so the img stays in the page while it loads.
  const held: Route[] = [];
  await page.route("https://i.ytimg.com/**", (route) => {
    held.push(route);
  });
  await page.goto("/items");
  const main = page.getByRole("main");
  const video = main.getByRole("article").filter({ hasText: SEED_ITEMS.claimedThisYear.title });
  // The image has alt="" (decorative: no role to select by), so it is found by tag.
  const img = video.locator("img");
  // The thumbnail link is aria-hidden (the title link is the row's link), so its icon is found by that attribute.
  const icon = video.locator('a[aria-hidden="true"] svg');
  await expect(img).toHaveCount(1);
  await expect(img).toHaveAttribute("alt", "");
  await expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
  await expect(icon).toBeVisible();
  const post = main.getByRole("article").filter({ hasText: SEED_ITEMS.postPartial.title });
  await expect(post).toBeVisible();
  await expect(post.locator("img")).toHaveCount(0);

  // The image fails: it leaves the row and the icon is what is left.
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await Promise.all(held.map((route) => route.abort()));
  await expect(img).toHaveCount(0);
  await expect(icon).toBeVisible();
});

test("signal-portal-overview-count: the overview's watch number equals the status count of the list its button opens", async ({
  page,
}) => {
  await page.goto("/");
  const headline = page.getByText(/^\d+ materia\S* wart\S* Twojej uwagi\.$/);
  await expect(headline).toBeVisible();
  const shown = Number((await headline.textContent())!.match(/^(\d+)/)![1]);
  expect(shown).toBeGreaterThan(0);
  await page.getByRole("link", { name: "Zobacz wybór →" }).click();
  await expect(page).toHaveURL(/\/items\?/);
  const status = page.getByRole("main").getByRole("status");
  await expect(status).toHaveText(/^\d+ materia/);
  const listed = Number((await status.textContent())!.match(/^(\d+)/)![1]);
  expect(listed).toBe(shown);
});
