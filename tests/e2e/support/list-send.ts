// TEST-ONLY: runs the engine's owner build/send and `newsletter send` against a fresh scratch root under
// $AI_DIGEST_E2E_DIR (never `data/`, never the portal's own root), so the portal's stores and other specs' state are
// untouched. The scratch root gets a read-only `VACUUM INTO` copy of the portal's newsletter.db reduced to one address.
// Mail leaves only through the test SMTP sink (the SMTP values `playwright.config.ts` gives the portal).
import Database from "better-sqlite3";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";

const REPO = resolve(__dirname, "../../..");

function scratchRoot(name: string): string {
  const dir = process.env.AI_DIGEST_E2E_DIR ?? "";
  if (dir.trim() === "" || !isAbsolute(dir)) throw new Error("list-send: AI_DIGEST_E2E_DIR is empty or relative");
  const root = join(dir, name);
  const rel = relative(join(REPO, "data"), root);
  if (rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))) throw new Error("list-send: root is inside the repo data/");
  return root;
}

/** Fresh scratch root holding only `address` as a subscriber, copied from the portal root's newsletter.db. */
export function prepareScratchRoot(address: string, baseURL: string): { run: (...args: string[]) => string } {
  const root = scratchRoot("list-send-root");
  rmSync(root, { recursive: true, force: true });
  mkdirSync(join(root, "data"), { recursive: true });
  const source = new Database(join(process.env.AI_DIGEST_E2E_DIR!, "root", "data", "newsletter.db"), { readonly: true });
  try {
    source.exec(`VACUUM INTO '${join(root, "data", "newsletter.db").replace(/'/g, "''")}'`);
  } finally {
    source.close();
  }
  const copy = new Database(join(root, "data", "newsletter.db"));
  try {
    copy.prepare("DELETE FROM subscribers WHERE address <> ?").run(address);
    const left = copy.prepare("SELECT count(*) AS n FROM subscribers WHERE state = 'confirmed'").get() as { n: number };
    if (left.n !== 1) throw new Error(`list-send: expected one confirmed subscriber in the copy, found ${left.n}`);
  } finally {
    copy.close();
  }
  const sinkPort = String(Number(process.env.E2E_PORT ?? 3102) + 1);
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "",
    AI_DIGEST_ROOT: root,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: sinkPort,
    SMTP_USER: "e2e-user",
    SMTP_PASS: "e2e-pass",
    MAIL_FROM: "portal@e2e.invalid",
    MAIL_TO: "owner-digest@e2e.invalid",
    PORTAL_PUBLIC_URL: baseURL,
    NODE_TLS_REJECT_UNAUTHORIZED: "0",
  };
  return {
    run: (...args: string[]) =>
      execFileSync("pnpm", ["exec", "tsx", "src/core/cli.ts", ...args], { cwd: REPO, env: env as NodeJS.ProcessEnv, encoding: "utf8", stdio: "pipe" }),
  };
}
