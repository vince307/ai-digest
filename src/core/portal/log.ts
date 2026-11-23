import { NAME } from "../../lib/client-error";

export interface LogDeps {
  now?: () => Date;
  logError?: (line: string) => void;
}

const WINDOW_MS = 60_000;
const CODE = /^[A-Z][A-Z0-9_]{0,40}$/;
const SEEN_MAX = 256;
const seen = new Map<string, number>();

/** Number of dedup keys held (tests). */
export function seenSize(): number {
  return seen.size;
}

/** Forgets the dedup state (tests). */
export function resetPortalLog(): void {
  seen.clear();
}

function describeOne(e: unknown): { text: string; coded: boolean; generic: boolean } {
  const name = e instanceof Error && NAME.test(e.name) ? e.name : "Error";
  const code = (e as { code?: unknown } | null)?.code;
  const coded = typeof code === "string" && CODE.test(code);
  return { text: coded ? `${name} ${code}` : name, coded, generic: name === "Error" };
}

/**
 * `<name> <code>` of an error: the name and a well-formed code only, never the message. A generic wrapper (name exactly
 * `Error`, no valid code, an `Error` cause) is described by its cause, one level only.
 */
export function describeDbError(e: unknown): string {
  const top = describeOne(e);
  const cause = e instanceof Error ? e.cause : undefined;
  if (top.generic && !top.coded && cause instanceof Error) return describeOne(cause).text;
  return top.text;
}

/** One `portal: <event> [detail] [| tail]` line on stderr, the same key at most once per 60 s per process (`dedup: false` for an event line: every call logs, no key is stored). Never throws. */
export function portalLog(
  event: string,
  opts: { detail?: string; tail?: string; error?: unknown; dedup?: false } = {},
  deps: LogDeps = {},
): void {
  try {
    const tail = opts.error !== undefined ? describeDbError(opts.error) : opts.tail;
    const line = `portal: ${event}${opts.detail ? ` ${opts.detail}` : ""}${tail ? ` | ${tail}` : ""}`;
    if (opts.dedup === false) {
      (deps.logError ?? ((l: string) => console.error(l)))(line);
      return;
    }
    const key = line;
    const at = (deps.now ?? (() => new Date()))().getTime();
    const last = seen.get(key);
    if (last !== undefined && at - last < WINDOW_MS) return;
    seen.delete(key);
    seen.set(key, at);
    // Oldest first: a Map iterates in insertion order, and a re-set key was moved to the end above.
    while (seen.size > SEEN_MAX) seen.delete(seen.keys().next().value as string);
    (deps.logError ?? ((l: string) => console.error(l)))(line);
  } catch {
    // logging must never break a request
  }
}

/** `portal: config missing or invalid: <NAMES>` (names sorted, joined by `,`), deduped. */
export function logConfigProblems(problems: string[], deps: LogDeps = {}): void {
  const names = problems.filter((p) => /^[A-Z_]+$/.test(p)).sort().join(",");
  portalLog("config missing or invalid:", { detail: names }, deps);
}
