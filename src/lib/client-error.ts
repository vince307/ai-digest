// The fixed words of a client error report and the browser-side sender. Client-safe: no src/core import.
// A report carries a kind, a route pattern, an error name, a digest and (stream only) a reason; never a message,
// a URL, a query string, a stack or user text.

export const CLIENT_ERROR_KINDS = [
  "boundary",
  "global",
  "window_error",
  "unhandled_rejection",
  "action_skew",
  "action_reject",
  "stream",
  "poll",
  "thumb",
] as const;
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];

export const ROUTE_PATTERNS = [
  "/",
  "/login",
  "/login/verify",
  "/items",
  "/items/[id]",
  "/items/[id]/share",
  "/sources",
  "/settings",
  "other",
] as const;

export const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
export const DIGEST = /^[A-Za-z0-9]{1,32}$/;
export const STREAM_REASON = /^(http_\d{3}|bad_frame|client|network|cut)$/;
export const POLL_REASON = /^(http_\d{3}|network)$/;
export const THUMB_REASON = /^all_failed$/;

/** The reason words a kind accepts. */
export function reasonWords(kind: string): RegExp {
  return kind === "poll" ? POLL_REASON : kind === "thumb" ? THUMB_REASON : STREAM_REASON;
}

const FIXED = new Set<string>(["/", "/login", "/login/verify", "/items", "/sources", "/settings"]);

/** The route pattern of a location pathname; the query and the hash never count. */
export function routePattern(pathname: string): string {
  const path = pathname.split(/[?#]/, 1)[0] ?? "";
  if (FIXED.has(path)) return path;
  if (/^\/items\/[^/]+$/.test(path)) return "/items/[id]";
  if (/^\/items\/[^/]+\/share$/.test(path)) return "/items/[id]/share";
  return "other";
}

/** The error's name when it is a plain identifier, `NonError` for a non-Error value, else `Error`. */
export function errorName(value: unknown): string {
  if (!(value instanceof Error)) return "NonError";
  return NAME.test(value.name) ? value.name : "Error";
}

/** The framework digest when it is a plain token (never a `NEXT_` control-flow one), else `none`. */
export function errorDigest(value: unknown): string {
  const raw = (value as { digest?: unknown } | null)?.digest;
  return typeof raw === "string" && DIGEST.test(raw) && !raw.startsWith("NEXT_") ? raw : "none";
}

/** The „Kod błędu” line of the error page: the digest, or null when the error has none (a client error). */
export function errorCodeLine(value: unknown): string | null {
  const digest = errorDigest(value);
  return digest === "none" ? null : `Kod błędu: ${digest}`;
}

const MAX_SENDS = 10;
const RETRY_MS = 2000;
const BUILD_SHA = /^[0-9a-f]{40}$/;
/** The inlined release id of this bundle, or `none` (an image built without it). */
export const CLIENT_BUILD: string = BUILD_SHA.test(process.env.NEXT_PUBLIC_AI_DIGEST_BUILD ?? "")
  ? (process.env.NEXT_PUBLIC_AI_DIGEST_BUILD as string)
  : "none";

// A key is reserved from the first attempt until the pair ends; it is marked sent only after a final answer.
const sent = new Set<string>();
const inFlight = new Set<string>();
let attempts = 0;

export interface ClientErrorInput {
  kind: ClientErrorKind;
  error?: unknown;
  reason?: string;
  digest?: string;
}

/** One attempt: `ok` on 2xx, `final` on a 4xx (429 included: the server's window outlasts a retry), else `retry`. */
async function attempt(body: string): Promise<"ok" | "final" | "retry"> {
  attempts += 1;
  try {
    const res = await fetch("/api/client-error", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    });
    if (res.ok) return "ok";
    return res.status >= 400 && res.status < 500 ? "final" : "retry";
  } catch {
    return "retry";
  }
}

/**
 * Posts one report: once per distinct report per page load (marked after the server answered, reserved while in flight),
 * one retry 2 s after a lost send or a 5xx, at most 10 attempts per load. Resolves true on 2xx, never rejects.
 */
export async function reportClientError(input: ClientErrorInput): Promise<boolean> {
  let key: string | null = null;
  try {
    const route = routePattern(window.location.pathname);
    const name = errorName(input.error);
    const digest = input.digest !== undefined && DIGEST.test(input.digest) ? input.digest : errorDigest(input.error);
    const allowed = reasonWords(input.kind);
    const reason = input.reason !== undefined && allowed.test(input.reason) ? input.reason : undefined;
    const k = `${input.kind}|${name}|${digest}|${route}|${reason ?? ""}`;
    if (sent.has(k) || inFlight.has(k) || attempts >= MAX_SENDS) return false;
    key = k;
    inFlight.add(k);
    const body = JSON.stringify({
      kind: input.kind,
      route,
      name,
      digest,
      build: CLIENT_BUILD,
      ...(reason ? { reason } : {}),
    });
    for (let n = 0; n < 2; n++) {
      if (n > 0) {
        await new Promise((r) => setTimeout(r, RETRY_MS));
        if (attempts >= MAX_SENDS) break;
      }
      const out = await attempt(body);
      if (out === "ok") {
        sent.add(k);
        inFlight.delete(k);
        return true;
      }
      if (out === "final") {
        sent.add(k);
        inFlight.delete(k);
        return false;
      }
    }
    inFlight.delete(k);
    return false;
  } catch {
    if (key) inFlight.delete(key);
    return false;
  }
}
