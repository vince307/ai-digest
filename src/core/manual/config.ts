import { dirname } from "node:path";
import { engineRoot } from "../status/engine-root";

/** The two manual kinds, the wrapper's `fetch` and `build-digest` steps (deploy/manual-fixtures.ts `KINDS`). */
export const MANUAL_KINDS = ["fetch", "build-digest"] as const;
export type ManualKind = (typeof MANUAL_KINDS)[number];

/** A request still pending after this long is „Serwer nie podjął żądania.”. */
export const NOT_PICKED_UP_MS = 60_000;
/** A `running` state older than the kind's worst-case hold is „Stan nieznany”. */
export const RUNNING_STALE_MS: Record<ManualKind, number> = { fetch: 1_200_000, "build-digest": 600_000 };

/**
 * The manual spool directory (`requests/` rw, `state/` ro): `AI_DIGEST_MANUAL_DIR` (trimmed), else `manual/` beside the
 * engine root, else null. Never the repo root.
 */
export function manualDir(env: Record<string, string | undefined>): string | null {
  const set = env.AI_DIGEST_MANUAL_DIR?.trim();
  if (set) return set;
  const root = engineRoot(env);
  return root === null ? null : `${dirname(root)}/manual`;
}
