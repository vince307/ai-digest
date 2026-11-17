// Risk: manual-run-only-after-login (named in the plan of S-08) — without a session the manual-run state and log are
// never served: the polling route answers 401 with no state field, and `/` shows the landing, not the dashboard section.
// Project `anon` (no storageState); read-only. It asserts nothing on the spool: the signed-in spec writes there in
// parallel (the action's own session check is the P4 reviewer row).
import { expect, test } from "@playwright/test";

test("manual-run-only-after-login: without a session the state route answers 401 with no state and / has no manual section", async ({
  page,
  request,
}) => {
  const res = await request.get("/api/manual-run", { maxRedirects: 0 });
  expect(res.status()).toBe(401);
  const body = await res.text();
  for (const field of ["installed", "latest", "scheduled", "log"]) expect(body).not.toContain(field);

  await page.goto("/");
  await expect(page.getByRole("button", { name: "Pobierz teraz" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Zbuduj digest teraz" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Wyloguj" })).toHaveCount(0);
});
