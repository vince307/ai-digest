import { readPortalConfig, readSessionConfig } from "./config";
import { logConfigProblems } from "./log";

type Env = Record<string, string | undefined>;

/** `portal: start config=ok|invalid` once at boot, plus the (names-only) problems line. Never throws, never exits. */
export function logStartup(
  env: Env,
  deps: { log?: (line: string) => void; logError?: (line: string) => void } = {},
): void {
  try {
    const log = deps.log ?? ((l: string) => console.log(l));
    const portal = readPortalConfig(env);
    const session = readSessionConfig(env);
    const problems = [...(portal.ok ? [] : portal.problems), ...(session.ok ? [] : session.problems)];
    const ok = portal.ok && session.ok;
    log(`portal: start config=${ok ? "ok" : "invalid"}`);
    if (!ok) logConfigProblems([...new Set(problems)], { logError: deps.logError });
  } catch {
    // startup logging must never stop the server
  }
}
