export interface LogDeps {
  now?: () => Date;
  logError?: (line: string) => void;
}

const WINDOW_MS = 60_000;
const CODE = /^[A-Z][A-Z0-9_]{0,40}$/;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const seen = new Map<string, number>();

/** Forgets the dedup state (tests). */
export function resetPortalLog(): void {
  seen.clear();
}

/** `<name> <code>` of an error: the name and a well-formed code only, never the message. */
export function describeDbError(e: unknown): string {
  const name = e instanceof Error && NAME.test(e.name) ? e.name : "Error";
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && CODE.test(code) ? `${name} ${code}` : name;
}

/** One `portal: <event> [detail] [| tail]` line on stderr, the same key at most once per 60 s per process. Never throws. */
export function portalLog(
  event: string,
  opts: { detail?: string; tail?: string; error?: unknown; dedupKey?: string } = {},
  deps: LogDeps = {},
): void {
  try {
    const tail = opts.error !== undefined ? describeDbError(opts.error) : opts.tail;
    const line = `portal: ${event}${opts.detail ? ` ${opts.detail}` : ""}${tail ? ` | ${tail}` : ""}`;
    const key = opts.dedupKey ?? line;
    const at = (deps.now ?? (() => new Date()))().getTime();
    const last = seen.get(key);
    if (last !== undefined && at - last < WINDOW_MS) return;
    seen.set(key, at);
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
