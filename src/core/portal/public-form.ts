// The shared guard of every logged-out form (newsletter sign-up now, S-09 later): a bounded body reader, the Origin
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

/**
 * Origin rule against the portal's own origin. `required` (the sign-up, a same-origin `fetch()` that always sends the
 * real origin): equal only, `null` refused. Not required (the mailed-link pages, whose native form POST carries
 * `Origin: null` under `Referrer-Policy: no-referrer`; the token is the capability there): a missing header or the
 * literal `null` pass, any other origin must be equal.
 */
export function originAllowed(header: string | null, publicUrl: string, opts: { required: boolean }): boolean {
  let own: string;
  try {
    own = new URL(publicUrl).origin;
  } catch {
    return false;
  }
  if (header === null) return !opts.required;
  if (header === "null") return !opts.required;
  return header === own;
}

export type WindowKind = "newsletter" | "newsletter_door";
const WINDOW_MS = 10 * 60_000;
const CAPS: Record<WindowKind, number> = { newsletter: 10, newsletter_door: 60 };

// One slot per process: route handlers are separate module graphs of one process (pattern of `portal/log.ts`).
const SLOT = Symbol.for("ai-digest.portal.public-form");
function slot(): Record<WindowKind, number[]> {
  const g = globalThis as unknown as Record<symbol, Record<WindowKind, number[]> | undefined>;
  return (g[SLOT] ??= { newsletter: [], newsletter_door: [] });
}

/** True and counted when the kind still has room in its 10-minute window; a refused call is not counted. */
export function windowAllows(kind: WindowKind, now: number): boolean {
  const hits = slot()[kind];
  while (hits.length > 0 && now - hits[0]! >= WINDOW_MS) hits.shift();
  if (hits.length >= CAPS[kind]) return false;
  hits.push(now);
  return true;
}

/** Forgets the windows (tests). */
export function resetPublicFormWindows(): void {
  const s = slot();
  s.newsletter.length = 0;
  s.newsletter_door.length = 0;
}

/** A bot fills the hidden field: anything but absent, null or blank text. */
export function honeypotFilled(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim() !== "";
  return true;
}
