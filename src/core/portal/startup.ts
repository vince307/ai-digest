import { readPortalConfig, readSessionConfig } from "./config";
import { logConfigProblems } from "./log";
import { tagWord } from "./release";

type Env = Record<string, string | undefined>;

/** `portal: start config=ok|invalid build=<12 hex|none>` once at boot, plus the (names-only) problems line. Never throws, never exits. */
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
    log(`portal: start config=${ok ? "ok" : "invalid"} build=${tagWord(env)}`);
    if (!ok) logConfigProblems([...new Set(problems)], { logError: deps.logError });
  } catch {
    // startup logging must never stop the server
  }
}
