import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Directory holding `.env`, `sources.yaml` and `data/`: `AI_DIGEST_ROOT` from the process
 * environment when set (a relative value resolves against the working directory), otherwise the
 * repo root, so the engine behaves the same whatever directory cron starts it in.
 */
export function resolveRoot(
  env: Record<string, string | undefined>,
  moduleUrl: string = import.meta.url,
): string {
  const override = env.AI_DIGEST_ROOT?.trim();
  if (override) return resolve(override);
  return resolve(fileURLToPath(new URL("../../", moduleUrl)));
}
