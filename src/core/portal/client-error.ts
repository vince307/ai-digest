import { CLIENT_ERROR_KINDS, DIGEST, NAME, ROUTE_PATTERNS, STREAM_REASON } from "../../lib/client-error";
import { portalLog, type LogDeps } from "./log";

export interface ClientErrorDeps extends LogDeps {
  now?: () => Date;
}

type Caller = "owner" | "anon";

const WINDOW_MS = 10 * 60_000;
const CAPS: Record<Caller, number> = { anon: 20, owner: 60 };
const windows: Record<Caller, { start: number; count: number; capLogged: boolean }> = {
  anon: { start: 0, count: 0, capLogged: false },
  owner: { start: 0, count: 0, capLogged: false },
};

/** Forgets the limiter state (tests). */
export function resetClientErrorLimits(): void {
  for (const w of Object.values(windows)) {
    w.start = 0;
    w.count = 0;
    w.capLogged = false;
  }
}

const KINDS = new Set<string>(CLIENT_ERROR_KINDS);
const ROUTES = new Set<string>(ROUTE_PATTERNS);

function validate(body: unknown): { kind: string; route: string; name: string; digest: string; reason?: string } | null {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const { kind, route, name, digest, reason } = b;
  if (typeof kind !== "string" || !KINDS.has(kind)) return null;
  if (typeof route !== "string" || !ROUTES.has(route)) return null;
  if (typeof name !== "string" || !NAME.test(name)) return null;
  if (typeof digest !== "string" || !(digest === "none" || DIGEST.test(digest))) return null;
  if (reason !== undefined && (typeof reason !== "string" || !STREAM_REASON.test(reason))) return null;
  return { kind, route, name, digest, ...(reason !== undefined ? { reason } : {}) };
}

/** Turns an untrusted body into one fixed-word `portal:` line or a refusal. Fields outside the fixed lists never reach a line. */
export function acceptClientError(body: unknown, caller: Caller, deps: ClientErrorDeps = {}): { status: 204 | 400 | 429 } {
  const report = validate(body);
  if (report === null) {
    portalLog("client_error=refused", { detail: `reason=bad_request cause=bad_body caller=${caller}` }, deps);
    return { status: 400 };
  }
  const at = (deps.now ?? (() => new Date()))().getTime();
  const w = windows[caller];
  if (w.start === 0 || at - w.start >= WINDOW_MS) {
    w.start = at;
    w.count = 0;
    w.capLogged = false;
  }
  if (w.count >= CAPS[caller]) {
    if (!w.capLogged) {
      w.capLogged = true;
      portalLog("client_error=capped", { detail: `caller=${caller}` }, deps);
    }
    return { status: 429 };
  }
  w.count += 1;
  const tail = report.reason !== undefined ? ` reason=${report.reason}` : "";
  portalLog(
    "client_error",
    { detail: `kind=${report.kind} route=${report.route} name=${report.name} digest=${report.digest} caller=${caller}${tail}` },
    deps,
  );
  return { status: 204 };
}
