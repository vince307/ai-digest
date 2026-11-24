// Risk: items-list-matches-engine (P3 slice; the full spec set lands in phase 6) — after login the list shows the
// seeded items in week groups, labelled by the handle from the engine's channel cache, with every row variant.
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";
import { SEED_ITEMS, SEED_SOURCES } from "./support/seed-constants";

test("items-list: after login the list shows week groups and every row variant from the engine's own data", async ({
  page,
}) => {
  await page.goto("/items");
  await expect(page.getByRole("heading", { level: 1, name: "Materiały" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Główna nawigacja" });
  await expect(nav.getByRole("link", { name: "Materiały" })).toHaveAttribute("aria-current", "page");

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 2, name: "Jeszcze nie w digeście" })).toBeVisible();
  await expect(main.getByRole("heading", { level: 2, name: /^Tydzień \d+ · \d{4}$/ }).first()).toBeVisible();

  const claimed = main.getByRole("article").filter({ hasText: SEED_ITEMS.claimedThisYear.title });
  await expect(
    claimed.getByRole("link", { name: SEED_ITEMS.claimedThisYear.title, exact: true }).first(),
  ).toHaveAttribute("href", `/items/${SEED_ITEMS.claimedThisYear.id}`);
  // The channel id is shown as the handle the cache maps it to.
  await expect(claimed).toContainText(SEED_SOURCES.steady);
  await expect(claimed).toContainText("Warto obejrzeć");
  await expect(claimed).toContainText(SEED_ITEMS.diacriticsTldr);
  await expect(claimed).toContainText(SEED_ITEMS.tagA);

  await expect(main.getByRole("article").filter({ hasText: SEED_ITEMS.postPartial.title })).toContainText(
    "tylko fragment wpisu",
  );
  await expect(main.getByRole("article").filter({ hasText: SEED_ITEMS.exhausted.title })).toContainText(
    "Nie udało się podsumować — brak werdyktu",
  );
  await expect(main.getByRole("article").filter({ hasText: SEED_ITEMS.noCaptionsOld.title })).toContainText(
    "Bez transkryptu — brak werdyktu",
  );
  await expect(main.getByRole("article").filter({ hasText: "e2eVidTrWait" })).toContainText(
    "W kolejce — transkrypt lub podsumowanie w toku",
  );
  // A channel missing from the (non-empty) cache is shown as removed (S-03 follow-up 12); its raw id stays only in
  // the title attribute.
  await expect(main.getByRole("article").filter({ hasText: SEED_ITEMS.gone.title })).toContainText("Usunięte źródło");
});

// Risk: items-browse-matches-engine — the list, its count, week groups and filters show exactly what the engine's own
// read model (`readItemList`, through tests/e2e/support/items-expected.ts) gives for the same database: no item
// dropped or duplicated, within 1 s. The anonymous side is in items.anon.spec.ts, the item page in item-page.spec.ts.
// Modelled on seed.spec.ts: storageState login, role-based locators, state waits, read-only (nothing to clean up).
interface Group {
  total: number;
  ids: string[];
  weeks: string[];
  weekValues: string[];
}
interface Expected {
  all: Group;
  none: Group;
  unclaimed: Group;
  weekFirst: Group;
  steady: Group;
  search: Group;
  details: Record<string, { url: string; title: string } | null>;
}

const SEARCH_TEXT = SEED_ITEMS.diacriticsTldr.toUpperCase().split(" ").slice(0, 2).join(" ");

function itemsExpected(): Expected {
  const dir = process.env.AI_DIGEST_E2E_DIR;
  expect(dir, "AI_DIGEST_E2E_DIR is set by playwright.config.ts").toBeTruthy();
  const out = execFileSync(
    "pnpm",
    ["exec", "tsx", "tests/e2e/support/items-expected.ts", join(dir!, "root"), SEARCH_TEXT],
    { encoding: "utf8" },
  );
  return JSON.parse(out.trim().split("\n").pop()!) as Expected;
}

const plural = (n: number) =>
  n === 1
    ? "1 materiał"
    : n % 10 >= 2 && n % 10 <= 4 && ![12, 13, 14].includes(n % 100)
      ? `${n} materiały`
      : `${n} materiałów`;

/** Waits for the count line, then reads the item ids of the rows (each row has an icon link and a title link). */
async function listedIds(page: Page, group: Group): Promise<string[]> {
  const main = page.getByRole("main");
  await expect(main.getByRole("status")).toHaveText(plural(group.total));
  const hrefs = await main
    .getByRole("article")
    .evaluateAll((rows) => rows.map((r) => r.querySelector("a")?.getAttribute("href") ?? ""));
  const ids = hrefs.map((h) => decodeURIComponent(h.replace("/items/", "")));
  // The count line is the page's own claim; every counted item must be a row (all groups fit one page).
  expect(ids).toHaveLength(group.total);
  return ids;
}

test("items-browse-matches-engine: ids, count and week groups equal the engine's read model, quickly", async ({
  page,
}) => {
  const expected = itemsExpected();
  const response = await page.goto("/items");
  expect(response?.status()).toBe(200);
  const ids = await listedIds(page, expected.all);
  expect(ids).toEqual(expected.all.ids);
  expect(new Set(ids).size).toBe(ids.length);
  const headings = await page.getByRole("main").getByRole("heading", { level: 2 }).allTextContents();
  expect(headings).toEqual(expected.all.weeks);
  const timing = await page.evaluate(() => {
    const [nav] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    return nav.responseEnd - nav.startTime;
  });
  expect(timing).toBeLessThan(1000);
});

test("items-browse-matches-engine: each filter narrows to the engine's ids and „Wyczyść filtry” restores the list", async ({
  page,
}) => {
  const expected = itemsExpected();
  expect(expected.none.total).toBeGreaterThan(0);
  expect(expected.none.total).toBeLessThan(expected.all.total);
  await page.goto("/items");
  await listedIds(page, expected.all);
  const filters = page.getByRole("search", { name: "Filtry materiałów" });

  // Verdict „Bez werdyktu”: waiting, no-transcript and failed items, per the engine's verdict mapping.
  await filters.getByLabel("Werdykt").selectOption("none");
  await filters.getByRole("button", { name: "Filtruj" }).click();
  expect(await listedIds(page, expected.none)).toEqual(expected.none.ids);
  // Anchor outside the read model: a queued video, an exhausted summary and a no-captions video have no verdict.
  for (const id of ["e2eVidTrWait", SEED_ITEMS.exhausted.id, SEED_ITEMS.noCaptionsOld.id]) {
    expect(expected.none.ids).toContain(id);
  }

  await page.getByRole("link", { name: "Wyczyść filtry" }).click();
  expect(await listedIds(page, expected.all)).toEqual(expected.all.ids);
  // The clear link is a soft navigation; the form must reset with the list (impl-review F1), not keep „Bez werdyktu”.
  await expect(filters.getByLabel("Werdykt")).toHaveValue("");

  // A digest week, the unclaimed group and a source by handle.
  await filters.getByLabel("Tydzień").selectOption(expected.all.weekValues[0]!);
  await filters.getByRole("button", { name: "Filtruj" }).click();
  expect(await listedIds(page, expected.weekFirst)).toEqual(expected.weekFirst.ids);

  await filters.getByLabel("Tydzień").selectOption("none");
  await filters.getByRole("button", { name: "Filtruj" }).click();
  expect(await listedIds(page, expected.unclaimed)).toEqual(expected.unclaimed.ids);

  await page.goto("/items");
  await filters.getByLabel("Źródło").selectOption(SEED_SOURCES.steady);
  await filters.getByRole("button", { name: "Filtruj" }).click();
  expect(await listedIds(page, expected.steady)).toEqual(expected.steady.ids);

  // The search word in another case still finds the diacritics summary text.
  await page.goto("/items");
  await filters.getByLabel("Szukaj w archiwum").fill(SEARCH_TEXT);
  await filters.getByRole("button", { name: "Filtruj" }).click();
  expect(expected.search.ids).toContain(SEED_ITEMS.claimedThisYear.id);
  expect(await listedIds(page, expected.search)).toEqual(expected.search.ids);

  await page.getByRole("link", { name: "Wyczyść filtry" }).click();
  expect(await listedIds(page, expected.all)).toEqual(expected.all.ids);
  await expect(filters.getByLabel("Szukaj w archiwum")).toHaveValue("");
});

test("items-thumbnail: YouTube's 120 px placeholder hides the image so the row keeps its icon, a real image stays", async ({
  page,
}) => {
  const svg = (w: number, h: number) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="gray"/></svg>`;
  // The seed's ids are fake: answer for them ourselves. The "claim" video gets a real-sized image, the rest the placeholder.
  await page.route("https://i.ytimg.com/**", (route) => {
    const real = route.request().url().includes(SEED_ITEMS.claimedThisYear.id);
    return route.fulfill({ contentType: "image/svg+xml", body: svg(real ? 320 : 120, real ? 180 : 90) });
  });
  await page.goto("/items");
  const main = page.getByRole("main");
  const claimed = main.getByRole("article").filter({ hasText: SEED_ITEMS.claimedThisYear.title });
  await expect(claimed.locator("img")).toHaveCount(1);
  const exhausted = main.getByRole("article").filter({ hasText: SEED_ITEMS.exhausted.title });
  await expect(exhausted.locator("img")).toBeHidden();
  await expect(exhausted.locator("img")).toHaveAttribute("data-thumb", "placeholder");
  await expect(claimed.locator("img")).toHaveAttribute("data-thumb", "ok");
  await expect(exhausted.locator("svg").first()).toBeVisible();
});

test("landing-gates: every aborted thumbnail is marked error and one thumb report is sent", async ({ page }) => {
  await page.route("https://i.ytimg.com/**", (route) => route.abort("blockedbyclient"));
  const reports: unknown[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/client-error" && r.method() === "POST") reports.push(r.postDataJSON());
  });
  await page.goto("/items");
  const thumbs = page.getByRole("main").locator("img[data-thumb]");
  await expect.poll(() => thumbs.count()).toBeGreaterThanOrEqual(3);
  await expect.poll(() => reports.length).toBe(1);
  expect(await page.getByRole("main").locator('img[data-thumb="ok"]').count()).toBe(0);
  for (const state of await thumbs.evaluateAll((els) => els.map((el) => el.getAttribute("data-thumb")))) {
    expect(state).toBe("error");
  }
  await expect(page.getByRole("main").locator('a[aria-hidden="true"]:has(img[data-thumb]) svg').first()).toBeVisible();
  expect(reports[0]).toMatchObject({ kind: "thumb", reason: "all_failed" });
  expect(Object.keys(reports[0] as object).sort()).toEqual(["build", "digest", "kind", "name", "reason", "route"]);
  await page.waitForTimeout(1500);
  expect(reports).toHaveLength(1);
});
