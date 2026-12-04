// Demo logins for specs: the real chain (door request, sink mail, confirm page), no shortcut into the store.
import type { Browser, BrowserContext } from "@playwright/test";
import { THUMB_FIXTURE_SVG } from "./test";
import { mailCount, waitForLinkTo } from "./mailbox";

/** A context with no owner cookie that answers the thumbnail host itself (a hand-made context bypasses the fixture). */
export async function freshContext(browser: Browser, baseURL: string): Promise<BrowserContext> {
  const ctx = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  await ctx.route("https://i.ytimg.com/**", (route) =>
    route.fulfill({ contentType: "image/svg+xml", body: THUMB_FIXTURE_SVG }),
  );
  return ctx;
}

/** Requests a demo link for `address`, follows the mailed link and confirms: the returned context holds the demo cookie. */
export async function demoLogin(browser: Browser, baseURL: string, address: string): Promise<BrowserContext> {
  const ctx = await freshContext(browser, baseURL);
  const before = mailCount();
  const res = await ctx.request.post("/api/demo/request", {
    headers: { "content-type": "application/json", origin: new URL(baseURL).origin },
    data: { email: address, consent: true, website: "" },
  });
  if (res.status() !== 202) throw new Error(`demo door answered ${res.status()}`);
  const link = await waitForLinkTo(address, before);
  const page = await ctx.newPage();
  await page.goto(link);
  await page.getByRole("button", { name: "Zaloguj" }).click();
  await page.waitForURL((u) => u.pathname === "/");
  await page.close();
  return ctx;
}
