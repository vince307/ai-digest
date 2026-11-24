// Risk: portal-client-errors (audit 2026-11-23 OB-210 client error channel + OB-220 the digest on the error page; no
// numeric id in test-plan.md, which covers phase 1 only). A crash on a signed-in page shows a truthful card and
// reaches the server journal through POST /api/client-error with fixed words only. The crash is forced through the
// gated E2E probe (header `x-ai-digest-e2e-crash`, accepted only with AI_DIGEST_E2E_CRASH + a root inside the run dir).
// Modelled on seed.spec.ts; role/text locators, state waits only. Signed-in session (project `chromium`).
import { expect, test } from "./support/test";
import type { Page } from "@playwright/test";

const CRASH_HEADER = "x-ai-digest-e2e-crash";
const FIXED_FIELDS = ["build", "digest", "kind", "name", "route"];

const isReport = (url: string, method: string) => new URL(url).pathname === "/api/client-error" && method === "POST";

async function crash(page: Page, mode: "server" | "client") {
  await page.setExtraHTTPHeaders({ [CRASH_HEADER]: mode });
  const report = page.waitForResponse((r) => isReport(r.url(), r.request().method()));
  await page.goto("/");
  return report;
}

test("portal-client-errors: a server crash shows the error card with its code and reports itself with fixed words only", async ({
  page,
}) => {
  const report = await crash(page, "server");
  await expect(page.getByRole("heading", { name: "Coś poszło nie tak" })).toBeVisible();
  const code = page.getByText(/^Kod błędu: [A-Za-z0-9]+$/);
  await expect(code).toBeVisible();
  expect(report.status()).toBe(204);
  const body = report.request().postDataJSON() as Record<string, string>;
  expect(Object.keys(body).sort()).toEqual(FIXED_FIELDS);
  expect(body.build).toBe("none");
  expect(body.kind).toBe("boundary");
  expect(body.route).toBe("/");
  // The page shows exactly the digest the report carries.
  await expect(code).toHaveText(`Kod błędu: ${body.digest}`);
  await expect(page.getByText("Zgłoszenie trafiło do dziennika serwera.")).toBeVisible();
});

test("portal-client-errors: a client crash has no code line, is reported with digest none and then says so", async ({
  page,
}) => {
  const report = await crash(page, "client");
  await expect(page.getByRole("heading", { name: "Coś poszło nie tak" })).toBeVisible();
  expect(report.status()).toBe(204);
  const body = report.request().postDataJSON() as Record<string, string>;
  expect(Object.keys(body).sort()).toEqual(FIXED_FIELDS);
  expect(body).toMatchObject({ kind: "boundary", digest: "none", route: "/" });
  await expect(page.getByText("Zgłoszenie trafiło do dziennika serwera.")).toBeVisible();
  await expect(page.getByText(/Kod błędu/)).toHaveCount(0);
});
