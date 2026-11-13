// Playwright project `engine-seed` (not `*.setup.ts`: that name belongs to the `setup` project): creates the engine
// root the portal under test reads, before `setup` logs in. Writes only under $AI_DIGEST_E2E_DIR, never `data/`.
// The seed runs through tsx: it imports engine code that Playwright's own loader cannot (`import.meta`).
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

test("seed the engine root through engine code", () => {
  const dir = process.env.AI_DIGEST_E2E_DIR;
  expect(dir, "AI_DIGEST_E2E_DIR is set by playwright.config.ts").toBeTruthy();
  execFileSync("pnpm", ["exec", "tsx", "tests/e2e/support/engine-seed.ts", join(dir!, "root")], { stdio: "pipe" });
});
