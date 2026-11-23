import { NAME } from "../../lib/client-error";

export interface LogDeps {
  env?: Record<string, string | undefined>;
  now?: () => Date;
  logError?: (line: string) => void;
}

const WINDOW_MS = 60_000;
const CODE = /^[A-Z][A-Z0-9_]{0,40}$/;
const SEEN_MAX = 256;
const seen = new Map<string, number>();
// Repeats swallowed by the dedup since the line last printed, keyed like `seen`.
const suppressed = new Map<string, number>();

/** Number of dedup keys held (tests). */
export function seenSize(): number {
  return seen.size;
}

/** Forgets the dedup state (tests). */
export function resetPortalLog(): void {
  seen.clear();
  suppressed.clear();
}

function describeOne(e: unknown): { text: string; coded: boolean; generic: boolean } {
  if (!(e instanceof Error)) return { text: "NonError", coded: false, generic: false };
  const name = NAME.test(e.name) ? e.name : "Error";
  const code = (e as { code?: unknown }).code;
  const coded = typeof code === "string" && CODE.test(code);
  return { text: coded ? `${name} ${code}` : name, coded, generic: name === "Error" };
}

const MAX_LINKS = 5;

/** The next link of a wrapped chain: the `cause`, else the first error of an `AggregateError`. */
function nextLink(e: unknown): unknown {
  if (!(e instanceof Error)) return undefined;
  if (e.cause !== undefined) return e.cause;
  if (e instanceof AggregateError && e.errors.length > 0) return e.errors[0];
  return undefined;
}

/**
 * `<name> <code>` of an error: the name and a well-formed code only, never the message. The first coded error of a
 * chain (`cause`, or the first error of an `AggregateError`, at most 5 links) names the line; with none coded, a
 * generic wrapper (name exactly `Error`) reads as its first non-generic link. A non-Error value is `NonError`.
 */
export function describeDbError(e: unknown): string {
  const links: unknown[] = [e];
  while (links.length < MAX_LINKS) {
    const next = nextLink(links[links.length - 1]);
    if (next === undefined) break;
    links.push(next);
  }
  const described = links.map(describeOne);
  const coded = described.find((d) => d.coded);
  if (coded) return coded.text;
  const top = described[0]!;
  if (!top.generic) return top.text;
  return (described.find((d) => !d.generic) ?? top).text;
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
    if (last !== undefined && at - last < WINDOW_MS) {
      suppressed.set(key, (suppressed.get(key) ?? 0) + 1);
      return;
    }
    seen.delete(key);
    seen.set(key, at);
    // Oldest first: a Map iterates in insertion order, and a re-set key was moved to the end above.
    while (seen.size > SEEN_MAX) {
      const oldest = seen.keys().next().value as string;
      seen.delete(oldest);
      suppressed.delete(oldest);
    }
    const swallowed = suppressed.get(key);
    suppressed.delete(key);
    const out =
      swallowed === undefined
        ? line
        : `portal: ${event}${opts.detail ? ` ${opts.detail}` : ""} suppressed=${swallowed}${tail ? ` | ${tail}` : ""}`;
    (deps.logError ?? ((l: string) => console.error(l)))(out);
  } catch {
    // logging must never break a request
  }
}

/** `portal: config missing or invalid: <NAMES>` (names sorted, joined by `,`), deduped. */
export function logConfigProblems(problems: string[], deps: LogDeps = {}): void {
  const names = problems.filter((p) => /^[A-Z_]+$/.test(p)).sort().join(",");
  portalLog("config missing or invalid:", { detail: names }, deps);
}
