// Risk: demo-account DA-E4…DA-E9 (no test-plan risk id; slice demo-account, plan Phase 6; nearest risk 7 „dane wrażliwe
// wyciekają”) — a demo visitor who came through the real door sees the owner's pages, but (a) no private value (a stored
// digest recipient, a guest's address, a prompt body, any USD figure) is in the HTML + RSC payload the browser receives,
// (b) every write is refused by the SERVER even with the UI bypassed, and (c) the owner sees the contact and can end the
// demo session. Mail only through the SMTP sink. Project `demo` (owner storage state; the demo visitor is a second context).
// Serial: DA-E4 logs the demo in once (the door allows 10 links a day), DA-E9 removes that contact and so comes last.
// The non-browser aspect of the manual-run log (LOG-MARKER) and the serialisation of every builder is covered by the
// `*.demo-props.test.ts` Vitest files of phase 4.
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { BrowserContext, Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { demoLogin } from "./support/demo";
import { DEMO_PRIVATE, DEMO_READONLY_ADDRESS, SEED_ITEMS, SEED_SOURCES } from "./support/seed-constants";
import { toast } from "./support/toast";

const ITEM = SEED_ITEMS.claimedThisYear.id;
const READ_ONLY = "W demo tylko podgląd";
const PAGES = ["/", "/sources", "/settings", "/guests", `/items/${ITEM}`];
const PRIVATE = [DEMO_PRIVATE.recipient, DEMO_PRIVATE.guest, DEMO_PRIVATE.promptBody, "równowartość ceny API"];

let demo: BrowserContext;
let baseURL = "";

const markers = (word: "set" | "clear") =>
  execFileSync("pnpm", ["exec", "tsx", "tests/e2e/support/demo-markers.ts", word], { stdio: "pipe" });

const guestRow = (page: Page) => page.getByRole("listitem").filter({ hasText: DEMO_PRIVATE.guest });

test.describe.serial("demo-account: read-only views, server refusals and the owner's contact", () => {
  test.beforeAll(async ({ browser, browser: b }, info) => {
    baseURL = String(info.project.use.baseURL);
    markers("set");
    // A guest row with a private address (through the owner's own UI, like guest-access); removed in afterAll.
    const owner = await b.newContext({ baseURL, storageState: "playwright/.auth/owner.json" });
    try {
      const page = await owner.newPage();
      await page.goto("/guests");
      await page.getByLabel("Adres gościa").fill(DEMO_PRIVATE.guest);
      await page.getByRole("button", { name: "Zaproś" }).click();
      await expect(toast(page)).toHaveText("Zaproszenie wysłane.");
    } finally {
      await owner.close();
    }
    demo = await demoLogin(browser, baseURL, DEMO_READONLY_ADDRESS);
  });

  test.afterAll(async ({ browser }) => {
    await demo?.close();
    markers("clear");
    const owner = await browser.newContext({ baseURL, storageState: "playwright/.auth/owner.json" });
    try {
      const page = await owner.newPage();
      await page.goto("/guests");
      const row = guestRow(page);
      if (await row.count()) {
        await row.getByRole("button", { name: "Usuń" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Usuń bezpowrotnie" }).click();
        await expect(row).toHaveCount(0);
      }
    } finally {
      await owner.close();
    }
  });

  test("DA-E4: after the real login the demo lands on the dashboard with the strip", async () => {
    const page = await demo.newPage();
    await page.goto("/");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator("[data-demo-strip]")).toContainText("DEMO · TYLKO PODGLĄD");
    await expect(page.getByRole("button", { name: "Wyślij mi próbkę" })).toBeVisible();
    await page.close();
  });

  test("DA-E5: the HTML and RSC payload of all five pages carry no private value for a demo, and do for the owner", async ({
    request,
  }) => {
    for (const path of PAGES) {
      const res = await demo.request.get(path);
      expect(res.status(), `demo ${path}`).toBe(200);
      const body = await res.text();
      for (const secret of PRIVATE) expect(body, `demo ${path} leaks ${secret}`).not.toContain(secret);
      expect(body, `demo ${path} strip`).toContain("DEMO · TYLKO PODGLĄD");
      expect(body, `demo ${path} caption`).toContain(READ_ONLY);
    }
    // The meta-check: the same planted values ARE in the owner's responses, so an empty search above would mean something.
    const owner = { settings: await (await request.get("/settings")).text(), guests: await (await request.get("/guests")).text() };
    expect(owner.settings).toContain(DEMO_PRIVATE.recipient);
    expect(owner.settings).toContain(DEMO_PRIVATE.promptBody);
    expect(owner.guests).toContain(DEMO_PRIVATE.guest);
  });

  test("DA-E6: the demo is turned from the share page back to the item", async () => {
    const page = await demo.newPage();
    await page.goto(`/items/${ITEM}/share`);
    await expect(page).toHaveURL(new RegExp(`/items/${ITEM}$`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.close();
  });

  test("DA-E7: the owner API routes answer 403 to a demo session", async () => {
    const same = { origin: new URL(baseURL).origin, "content-type": "application/json" };
    const posts = [`/api/items/${ITEM}/chat`, `/api/items/${ITEM}/share`, "/api/settings/preview"];
    for (const path of posts) {
      const res = await demo.request.post(path, { headers: same, data: {} });
      expect(res.status(), path).toBe(403);
      expect(await res.json(), path).toEqual({ error: "forbidden" });
    }
    const manual = await demo.request.get("/api/manual-run");
    expect(manual.status()).toBe(403);
    expect(await manual.json()).toEqual({ error: "forbidden" });
  });

  test("DA-E8: an owner's Server Action posted with the demo cookie is refused by the server and changes nothing", async ({
    browser,
    request,
  }) => {
    const demoCookies = (await demo.cookies()).filter((c) => /demo/.test(c.name));
    expect(demoCookies.length).toBeGreaterThan(0);
    const spool = join(process.env.AI_DIGEST_E2E_DIR!, "manual", "requests");
    const requests = () => readdirSync(spool).length;
    const sourcesBefore = await (await request.get("/sources")).text();
    const settingsBefore = await (await request.get("/settings")).text();
    const spoolBefore = requests();

    // The OWNER's page carries the real bound action; only then the cookie is swapped for the demo's.
    const swap = async (path: string) => {
      const ctx = await browser.newContext({ baseURL, storageState: "playwright/.auth/owner.json" });
      const page = await ctx.newPage();
      await page.goto(path);
      await ctx.clearCookies();
      await ctx.addCookies(demoCookies);
      return { ctx, page };
    };

    {
      const { ctx, page } = await swap("/sources");
      await page.getByLabel("Adres kanału (@nazwa) lub kanału RSS/Atom").fill("https://demo-refusal.e2e.invalid/feed");
      await page.getByRole("button", { name: "Dodaj" }).click();
      await expect(page).toHaveURL(/\/items(\?.*)?$/);
      await ctx.close();
    }
    {
      const { ctx, page } = await swap("/settings");
      await page.getByRole("button", { name: "Zapisz filtry" }).click();
      await expect(page).toHaveURL(/\/items(\?.*)?$/);
      await ctx.close();
    }
    {
      const { ctx, page } = await swap("/");
      await page.getByRole("button", { name: "Pobierz teraz" }).click();
      await expect(page).toHaveURL(/\/items(\?.*)?$/);
      await ctx.close();
    }

    // Read back as the owner: nothing changed.
    const sourcesAfter = await (await request.get("/sources")).text();
    expect(sourcesAfter).not.toContain("demo-refusal.e2e.invalid");
    expect(sourcesAfter).toContain(SEED_SOURCES.steady);
    expect(sourcesBefore).not.toContain("demo-refusal.e2e.invalid");
    expect((await (await request.get("/settings")).text()).length).toBeGreaterThan(0);
    expect(settingsBefore).toContain(DEMO_PRIVATE.recipient);
    expect(requests()).toBe(spoolBefore);
  });

  test("DA-E9: the owner sees the demo contact and the tile, and removing it ends the demo session", async ({ page }) => {
    await page.goto("/guests");
    const contacts = page.getByRole("region", { name: "Kontakty demo" });
    const row = contacts.getByRole("listitem").filter({ hasText: DEMO_READONLY_ADDRESS });
    await expect(row).toContainText("wejść: 1");
    await page.goto("/");
    const tile = page.locator("[data-demo-tile]");
    await expect(tile).toContainText("Demo: nowych w 7 dni");
    expect(Number((await tile.innerText()).match(/\d+/g)!.pop())).toBeGreaterThanOrEqual(1);

    await page.goto("/guests");
    await row.getByRole("button", { name: "Usuń" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Usuń bezpowrotnie" }).click();
    await expect(row).toHaveCount(0);

    const gone = await demo.newPage();
    await gone.goto("/sources");
    await expect(gone).toHaveURL(/\/login/);
    await gone.close();
  });
});
