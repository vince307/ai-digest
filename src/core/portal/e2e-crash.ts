import { engineRootInsideE2eDir } from "./e2e-dir";

type Env = Record<string, string | undefined>;

export const CRASH_HEADER = "x-ai-digest-e2e-crash";

/**
 * The E2E crash probe is accepted only with `AI_DIGEST_E2E_CRASH=1`, `AI_DIGEST_E2E_DIR` set and the engine root
 * strictly inside it. Same guard as the chat fake; the flag is set by `playwright.config.ts` only.
 */
export function crashAccepted(env: Env): boolean {
  return env.AI_DIGEST_E2E_CRASH === "1" && engineRootInsideE2eDir(env);
}

/** What the probe does for a request: null unless `crashAccepted(env)` holds and the header is `server` or `client`. */
export function crashMode(env: Env, headerValue: string | null | undefined): "server" | "client" | null {
  if (!crashAccepted(env)) return null;
  return headerValue === "server" || headerValue === "client" ? headerValue : null;
}
