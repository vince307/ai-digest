import { statSync } from "node:fs";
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

/** The portal-writable sources store under a root. */
export function sourcesStorePath(root: string): string {
  return join(root, "data", "sources.yaml");
}

/** The tracked seed file in the root. */
export function sourcesSeedPath(root: string): string {
  return join(root, "sources.yaml");
}

/**
 * The effective sources file: the data store when it exists (even if invalid: no silent fallback, that would resurrect
 * removed sources), else the root seed. Never creates anything.
 */
export function resolveSources(root: string): { path: string; store: "data" | "root" } {
  const data = sourcesStorePath(root);
  try {
    statSync(data);
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    // Only a store that is certainly absent falls back; any other error (EACCES on data/, EIO) keeps the data path, so
    // the reader's own error names the store instead of silently reading the pre-switch root file.
    if (code === "ENOENT" || code === "ENOTDIR") return { path: sourcesSeedPath(root), store: "root" };
  }
  return { path: data, store: "data" };
}
