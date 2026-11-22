// The one place specs import `test`/`expect` from. Every browser context aborts requests to YouTube's thumbnail host,
// so no spec can reach the internet through an item thumbnail (the thumbnail hides itself on a failed load).
// A context made by hand with `browser.newContext()` bypasses this fixture and must route the host itself.
import { expect, test as base } from "@playwright/test";

export const test = base.extend({
  context: async ({ context }, provide) => {
    await context.route("https://i.ytimg.com/**", (route) => route.abort("blockedbyclient"));
    await provide(context);
  },
});

export { expect };
