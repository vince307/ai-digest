// Risk: portal-client-errors (OB-210) for a logged-out visitor: an error on the public landing or the login screen
// reaches the server journal through the rate-limited, session-free POST /api/client-error, with fixed words only.
// The crash on /login is forced through the gated E2E probe. Project `anon` (no storageState). The anon cap is 20 per
// 10 minutes per process; this file sends 2.
import { expect, test } from "./support/test";

const isReport = (url: string, method: string) => new URL(url).pathname === "/api/client-error" && method === "POST";

test("portal-client-errors: an uncaught error on the landing is reported as window_error for route /", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Mniej szumu. Więcej konkretów.", level: 1 })).toBeVisible();
  const report = page.waitForResponse((r) => isReport(r.url(), r.request().method()));
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error("e2e landing error");
    }, 0);
  });
  const res = await report;
  expect(res.status()).toBe(204);
  const body = res.request().postDataJSON() as Record<string, string>;
  expect(Object.keys(body).sort()).toEqual(["build", "digest", "kind", "name", "route"]);
  expect(body.build).toBe("none");
  expect(body).toMatchObject({ kind: "window_error", route: "/", name: "Error" });
});

test("portal-client-errors: a crash on the login screen shows the error card in place and reports it", async ({
  page,
}) => {
  await page.setExtraHTTPHeaders({ "x-ai-digest-e2e-crash": "client" });
  const report = page.waitForResponse((r) => isReport(r.url(), r.request().method()));
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Coś poszło nie tak" })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  expect((await report).status()).toBe(204);
  await expect(page.getByText("Zgłoszenie trafiło do dziennika serwera.")).toBeVisible();
});
