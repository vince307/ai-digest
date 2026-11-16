/**
 * The login URL a client sends the owner to when a request answers 401 (the session ended): the page the owner is on
 * comes back as `next`. Client-safe (no `src/core`); only a same-origin path is kept, anything else falls back to `/`.
 */
export function loginRedirectUrl(path: string): string {
  const safe = path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : "/";
  return `/login?next=${encodeURIComponent(safe)}`;
}
