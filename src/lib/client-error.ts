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
const sent = new Set<string>();

export interface ClientErrorInput {
  kind: ClientErrorKind;
  error?: unknown;
  reason?: string;
  digest?: string;
}

/** Posts one report; once per distinct report per page load, at most 10 per load. Resolves true on 2xx, never rejects. */
export async function reportClientError(input: ClientErrorInput): Promise<boolean> {
  try {
    const route = routePattern(window.location.pathname);
    const name = errorName(input.error);
    const digest = input.digest !== undefined && DIGEST.test(input.digest) ? input.digest : errorDigest(input.error);
    const reason = input.reason !== undefined && STREAM_REASON.test(input.reason) ? input.reason : undefined;
    const key = `${input.kind}|${name}|${digest}|${route}|${reason ?? ""}`;
    if (sent.has(key) || sent.size >= MAX_SENDS) return false;
    sent.add(key);
    const res = await fetch("/api/client-error", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: input.kind, route, name, digest, ...(reason ? { reason } : {}) }),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}
