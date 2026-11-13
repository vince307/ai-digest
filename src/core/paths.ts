import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Directory holding `.env`, `sources.yaml` and `data/`: `AI_DIGEST_ROOT` from the process
 * environment when set (a relative value resolves against the working directory), otherwise the
 * repo root, so the engine behaves the same whatever directory cron starts it in. A variable that is
 * set but blank is refused: it is almost always an unexpanded value, and falling back to the repo root
 * would write the maintainer's own `data/`.
 */
export function resolveRoot(
  env: Record<string, string | undefined>,
  moduleUrl: string = import.meta.url,
): string {
  if (env.AI_DIGEST_ROOT !== undefined) {
    const override = env.AI_DIGEST_ROOT.trim();
    if (!override) throw new Error("AI_DIGEST_ROOT is set but empty; unset it to use the repo root");
    return resolve(override);
  }
  return resolve(fileURLToPath(new URL("../../", moduleUrl)));
}

/** The engine database file under a root; the one place that names it. */
export function engineDbPath(root: string): string {
  return join(root, "data", "ai-digest.db");
}
