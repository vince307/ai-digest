import { CLIENT_ERROR_KINDS, DIGEST, NAME, reasonWords, ROUTE_PATTERNS } from "../../lib/client-error";
import { portalLog, type LogDeps } from "./log";
import type { Caller } from "./caller";
import { buildWord, tagWord } from "./release";

export interface ClientErrorDeps extends LogDeps {
  now?: () => Date;
}


const WINDOW_MS = 10 * 60_000;
const CAPS: Record<Caller, number> = { anon: 20, owner: 60, guest: 30, demo: 20 };
type Window = { start: number; count: number; capLogged: boolean; dropped: number };
type Windows = Record<Caller, Window>;
// One copy per process across Next's module graphs (see `log.ts`): a globalThis slot.
const SLOT = Symbol.for("ai-digest.portal.client-error");
function windows(): Windows {
  const g = globalThis as unknown as Record<symbol, Windows | undefined>;
  return (g[SLOT] ??= {
    anon: { start: 0, count: 0, capLogged: false, dropped: 0 },
    owner: { start: 0, count: 0, capLogged: false, dropped: 0 },
    guest: { start: 0, count: 0, capLogged: false, dropped: 0 },
    demo: { start: 0, count: 0, capLogged: false, dropped: 0 },
  });
}

/** Prints the pending `dropped=` count of each caller window once and zeroes it (process exit). */
export function flushClientErrorDrops(deps: ClientErrorDeps = {}): void {
  for (const caller of ["anon", "owner", "guest", "demo"] as const) {
    const w = windows()[caller];
    if (w.dropped > 0) {
      const dropped = w.dropped;
      w.dropped = 0;
      portalLog("client_error=dropped", { detail: `caller=${caller} dropped=${dropped}`, dedup: false }, deps);
    }
  }
}

/** Forgets the limiter state (tests). */
export function resetClientErrorLimits(): void {
  for (const w of Object.values(windows())) {
    w.start = 0;
    w.count = 0;
    w.capLogged = false;
    w.dropped = 0;
  }
}

const KINDS = new Set<string>(CLIENT_ERROR_KINDS);
const ROUTES = new Set<string>(ROUTE_PATTERNS);

type Report = { kind: string; route: string; name: string; digest: string; reason?: string; build?: string };

function validate(body: unknown): Report | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const { kind, route, name, digest, reason, build } = b;
  if (typeof kind !== "string" || !KINDS.has(kind)) return null;
  if (typeof route !== "string" || !ROUTES.has(route)) return null;
  if (typeof name !== "string" || !NAME.test(name)) return null;
  if (typeof digest !== "string" || !(digest === "none" || DIGEST.test(digest))) return null;
  if (reason !== undefined && (typeof reason !== "string" || !reasonWords(kind).test(reason))) return null;
  if (kind === "thumb" && reason === undefined) return null;
  if (build !== undefined && typeof build !== "string") return null;
  return { kind, route, name, digest, ...(reason !== undefined ? { reason } : {}), ...(build !== undefined ? { build } : {}) };
}

// Rolls the caller's window when it has run out; the first call after a window that dropped reports shows the count.
function rollWindow(caller: Caller, deps: ClientErrorDeps): Window {
  const at = (deps.now ?? (() => new Date()))().getTime();
  const w = windows()[caller];
  if (w.start === 0 || at - w.start >= WINDOW_MS) {
    const dropped = w.dropped;
    w.start = at;
    w.count = 0;
    w.capLogged = false;
    w.dropped = 0;
    if (dropped > 0) portalLog("client_error=dropped", { detail: `caller=${caller} dropped=${dropped}`, dedup: false }, deps);
  }
  return w;
}

/** A 413 or 415 refusal of the route: one fixed-word line, counted in the caller's window like a report (over the cap it logs nothing). */
export function refuseClientError(cause: "bad_type" | "too_large", caller: Caller, deps: ClientErrorDeps = {}): void {
  const w = rollWindow(caller, deps);
  if (w.count >= CAPS[caller]) {
    w.dropped += 1;
    return;
  }
  w.count += 1;
  portalLog("client_error=refused", { detail: `reason=bad_request cause=${cause} caller=${caller}` }, deps);
}

/** Turns an untrusted body into one fixed-word `portal:` line or a refusal. Fields outside the fixed lists never reach a line. */
export function acceptClientError(body: unknown, caller: Caller, deps: ClientErrorDeps = {}): { status: 204 | 400 | 429 } {
  const report = validate(body);
  const w = rollWindow(caller, deps);
  if (report === null) {
    if (w.count >= CAPS[caller]) {
      w.dropped += 1;
      return { status: 400 };
    }
    w.count += 1;
    portalLog("client_error=refused", { detail: `reason=bad_request cause=bad_body caller=${caller}` }, deps);
    return { status: 400 };
  }
  if (w.count >= CAPS[caller]) {
    w.dropped += 1;
    if (!w.capLogged) {
      w.capLogged = true;
      portalLog("client_error=capped", { detail: `caller=${caller}` }, deps);
    }
    return { status: 429 };
  }
  w.count += 1;
  const env = deps.env ?? process.env;
  const tail = report.reason !== undefined ? ` reason=${report.reason}` : "";
  portalLog(
    "client_error",
    {
      detail: `kind=${report.kind} route=${report.route} name=${report.name} digest=${report.digest} caller=${caller}${tail} tag=${tagWord(env)} build=${buildWord(report.build, env)}`,
    },
    deps,
  );
  return { status: 204 };
}
