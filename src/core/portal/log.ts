import { NAME } from "../../lib/client-error";

export interface LogDeps {
  env?: Record<string, string | undefined>;
  now?: () => Date;
  logError?: (line: string) => void;
}

const WINDOW_MS = 60_000;
const CODE = /^[A-Z][A-Z0-9_]{0,40}$/;
const SEEN_MAX = 256;

type Pending = { count: number; head: string; tail: string };
type LogState = { seen: Map<string, number>; suppressed: Map<string, Pending> };

// Next bundles instrumentation, route handlers and Server Actions as separate module graphs of one process, so the
// dedup state lives on a globalThis slot (the pattern of `src/core/chat/active-turn.ts`): one copy per process.
const SLOT = Symbol.for("ai-digest.portal.log");
function state(): LogState {
  const g = globalThis as unknown as Record<symbol, LogState | undefined>;
  return (g[SLOT] ??= { seen: new Map(), suppressed: new Map() });
}

/** Number of dedup keys held (tests). */
export function seenSize(): number {
  return state().seen.size;
}

/** Forgets the dedup state (tests). */
export function resetPortalLog(): void {
  state().seen.clear();
  state().suppressed.clear();
}

function emit(line: string, deps: LogDeps): void {
  (deps.logError ?? ((l: string) => console.error(l)))(line);
}

// A pure count of swallowed repeats, with no new occurrence: the same line with `repeats=<n>` before the tail.
function flushOne(p: Pending, deps: LogDeps): void {
  emit(`${p.head} repeats=${p.count}${p.tail ? ` | ${p.tail}` : ""}`, deps);
}

/** Prints every pending swallowed-repeat count once as a `repeats=<n>` line (process exit). Never throws. */
export function flushPortalLog(deps: LogDeps = {}): void {
  try {
    const st = state();
    for (const [key, p] of st.suppressed) {
      st.suppressed.delete(key);
      st.seen.delete(key);
      flushOne(p, deps);
    }
  } catch {
    // logging must never break a request
  }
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
    const head = `portal: ${event}${opts.detail ? ` ${opts.detail}` : ""}`;
    const line = `${head}${tail ? ` | ${tail}` : ""}`;
    const st = state();
    const at = (deps.now ?? (() => new Date()))().getTime();
    // Expired keys with swallowed repeats flush first, except this call's own key (it prints itself with suppressed=).
    for (const [k, p] of st.suppressed) {
      const last = st.seen.get(k);
      if (k !== line && last !== undefined && at - last >= WINDOW_MS) {
        st.suppressed.delete(k);
        st.seen.delete(k);
        flushOne(p, deps);
      }
    }
    if (opts.dedup === false) {
      emit(line, deps);
      return;
    }
    const key = line;
    const last = st.seen.get(key);
    if (last !== undefined && at - last < WINDOW_MS) {
      const p = st.suppressed.get(key);
      if (p) p.count += 1;
      else st.suppressed.set(key, { count: 1, head, tail: tail ?? "" });
      return;
    }
    st.seen.delete(key);
    st.seen.set(key, at);
    // Oldest first: a Map iterates in insertion order, and a re-set key was moved to the end above.
    while (st.seen.size > SEEN_MAX) {
      const oldest = st.seen.keys().next().value as string;
      st.seen.delete(oldest);
      const lost = st.suppressed.get(oldest);
      st.suppressed.delete(oldest);
      if (lost) flushOne(lost, deps);
    }
    const swallowed = st.suppressed.get(key);
    st.suppressed.delete(key);
    emit(swallowed === undefined ? line : `${head} suppressed=${swallowed.count}${tail ? ` | ${tail}` : ""}`, deps);
  } catch {
    // logging must never break a request
  }
}

/** `portal: config missing or invalid: <NAMES>` (names sorted, joined by `,`), deduped. */
export function logConfigProblems(problems: string[], deps: LogDeps = {}): void {
  const names = problems.filter((p) => /^[A-Z_]+$/.test(p)).sort().join(",");
  portalLog("config missing or invalid:", { detail: names }, deps);
}
