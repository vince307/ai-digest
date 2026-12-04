// The shared guard of every logged-out form (newsletter sign-up, tester request): a bounded body reader, the Origin
// rule, a per-process window and the honeypot test. Fixed words only; nothing here sees or logs an address.

/** The body up to `capBytes`, or null past it. Counted while streaming, so a chunked or lying body is cancelled at the cap. */
export async function readBoundedBody(request: Request, capBytes: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > capBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > capBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Why the Origin header passed or failed: `absent` (no header), `null` (the literal), `mismatch` (present and not the portal's own origin). */
export type OriginCause = "ok" | "absent" | "null" | "mismatch";

function ownOrigin(publicUrl: string): string | null {
  try {
    return new URL(publicUrl).origin;
  } catch {
    return null;
  }
}

/**
 * The one Origin rule's verdict, as a fixed word. An unparsable `publicUrl` answers `mismatch` for a present header
 * other than `null` (both doors check configuration first, so it is unreachable from them).
 */
export function originCause(header: string | null, publicUrl: string): OriginCause {
  if (header === null) return "absent";
  if (header === "null") return "null";
  return header === ownOrigin(publicUrl) ? "ok" : "mismatch";
}

/**
 * Origin rule against the portal's own origin. `required` (the sign-up, a same-origin `fetch()` that always sends the
 * real origin): equal only, `null` refused. Not required (the mailed-link pages, whose native form POST carries
 * `Origin: null` under `Referrer-Policy: no-referrer`; the token is the capability there): a missing header or the
 * literal `null` pass, any other origin must be equal. Derived from `originCause`; an unparsable `publicUrl` allows nothing.
 */
export function originAllowed(header: string | null, publicUrl: string, opts: { required: boolean }): boolean {
  if (ownOrigin(publicUrl) === null) return false;
  const cause = originCause(header, publicUrl);
  return cause === "ok" || (!opts.required && (cause === "absent" || cause === "null"));
}

/** Shared door answers: every public response is `private, no-store`. */
export const NO_STORE = "private, no-store";
export const JSON_TYPE = /^application\/json(\s*;|$)/i;
export const answer = (status: number, extra: Record<string, string> = {}) =>
  new Response(null, { status, headers: { "cache-control": NO_STORE, ...extra } });
/** The `202 {}` of an accepted (or deliberately indistinguishable) request. */
export const accepted = () =>
  new Response("{}", { status: 202, headers: { "cache-control": NO_STORE, "content-type": "application/json" } });

export type WindowKind = "newsletter" | "newsletter_door" | "tester" | "demo";
const MIN = 60_000;
const TABLE: Record<WindowKind, { ms: number; cap: number }> = {
  newsletter: { ms: 10 * MIN, cap: 10 },
  newsletter_door: { ms: 10 * MIN, cap: 60 },
  tester: { ms: 60 * MIN, cap: 5 },
  demo: { ms: 10 * MIN, cap: 10 },
};

// One slot per process: route handlers are separate module graphs of one process (pattern of `portal/log.ts`).
const SLOT = Symbol.for("ai-digest.portal.public-form");
function slot(): Record<WindowKind, number[]> {
  const g = globalThis as unknown as Record<symbol, Record<WindowKind, number[]> | undefined>;
  const s = (g[SLOT] ??= { newsletter: [], newsletter_door: [], tester: [], demo: [] });
  // A slot that survived a dev hot reload may lack a kind added later.
  for (const kind of Object.keys(TABLE) as WindowKind[]) s[kind] ??= [];
  return s;
}

/** True and counted when the kind still has room in its window (newsletter and demo 10 min, tester 60 min); a refused call is not counted. */
export function windowAllows(kind: WindowKind, now: number): boolean {
  const hits = slot()[kind];
  while (hits.length > 0 && now - hits[0]! >= TABLE[kind].ms) hits.shift();
  if (hits.length >= TABLE[kind].cap) return false;
  hits.push(now);
  return true;
}

/** Forgets the windows (tests). */
export function resetPublicFormWindows(): void {
  const s = slot();
  s.newsletter.length = 0;
  s.newsletter_door.length = 0;
  s.tester.length = 0;
  s.demo.length = 0;
}

/** A bot fills the hidden field: anything but absent, null or blank text. */
export function honeypotFilled(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim() !== "";
  return true;
}
