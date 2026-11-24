// The one place specs import `test`/`expect` from. Every browser context answers requests to YouTube's thumbnail host
// itself with one fixed 320x180 SVG, so no spec can reach the internet through an item thumbnail and an ordinary page
// load settles its thumbnails as loaded (a failing image would send the mass-failure report and spend the server's
// shared owner cap). A spec that needs a failure routes the host itself on the page (page routes win over this one).
// A context made by hand with `browser.newContext()` bypasses this fixture and must route the host itself.
import { expect, test as base } from "@playwright/test";

export const THUMB_FIXTURE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="gray"/></svg>';

export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.route("https://i.ytimg.com/**", (route) =>
      route.fulfill({ contentType: "image/svg+xml", body: THUMB_FIXTURE_SVG }),
    );
    await provide(context);
  },
});

export { expect };
