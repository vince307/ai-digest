/**
 * The engine root the portal reads: `AI_DIGEST_ENGINE_ROOT` (trimmed), else `AI_DIGEST_ROOT` (trimmed), else null.
 * Never `resolveRoot`: its repo-root fallback would read the maintainer's own `data/`.
 */
export function engineRoot(env: Record<string, string | undefined>): string | null {
  for (const name of ["AI_DIGEST_ENGINE_ROOT", "AI_DIGEST_ROOT"]) {
    const v = env[name]?.trim();
    if (v) return v;
  }
  return null;
}
