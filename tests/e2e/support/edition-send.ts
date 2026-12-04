// TEST-ONLY: builds and sends one digest edition (the Tuesday one) in the E2E engine root through the engine's own CLI, so
// the portal's `editions.db` holds a sent edition for the demo sample. Same refusals as `list-send.ts` (empty, relative or repo
// `data/` root). Mail leaves only through the test SMTP sink. Runs through tsx (the engine uses `import.meta`).
import { execFileSync } from "node:child_process";
import { isAbsolute, join, relative, resolve } from "node:path";

const REPO = resolve(__dirname, "../../..");

export function sendTuesdayEdition(baseURL: string): string {
  const dir = process.env.AI_DIGEST_E2E_DIR ?? "";
  if (dir.trim() === "" || !isAbsolute(dir)) throw new Error("edition-send: AI_DIGEST_E2E_DIR is empty or relative");
  const root = join(dir, "root");
  const rel = relative(join(REPO, "data"), root);
  if (rel === "" || (!rel.startsWith("..") && !isAbsolute(rel))) throw new Error("edition-send: root is inside the repo data/");
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "",
    AI_DIGEST_ROOT: root,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(Number(process.env.E2E_PORT ?? 3102) + 1),
    SMTP_USER: "e2e-user",
    SMTP_PASS: "e2e-pass",
    MAIL_FROM: "portal@e2e.invalid",
    MAIL_TO: "owner-digest@e2e.invalid",
    PORTAL_PUBLIC_URL: baseURL,
    NODE_TLS_REJECT_UNAUTHORIZED: "0",
  };
  const run = (...args: string[]) =>
    execFileSync("pnpm", ["exec", "tsx", "src/core/cli.ts", ...args], { cwd: REPO, env: env as NodeJS.ProcessEnv, encoding: "utf8", stdio: "pipe" });
  const built = run("build-digest", "--tuesday");
  // The seed leaves older unsent week rows without files: a bare `send` would try them first, so name the edition.
  const label = /edition=(\d{4}-W\d{2}-\d)/.exec(built)?.[1];
  if (label === undefined) throw new Error(`edition-send: no edition label in the build line: ${built}`);
  const sent = run("send", label);
  return `${built}\n${sent}`;
}
