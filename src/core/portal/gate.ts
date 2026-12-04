// The portal's one public-page rule: a logged-out GET or HEAD of exactly "/"
// is answered by the static landing, rewritten to LANDING_PATH by the proxy.
// Methods arrive upper-case from Next and are not normalised here.
export const LANDING_PATH = "/landing";

// Next runs the proxy again on the rewrite target (measured in the Phase 2 smoke: without this the rewritten request
// was redirected to /login), so the rewrite marks its request and only a marked request reaches LANDING_PATH. A direct
// GET /landing carries no mark and stays gated; a client that sends the header gets the same data-free page.
export const LANDING_HEADER = "x-ai-digest-landing";

export function landingRewrite(pathname: string, method: string, signedIn: boolean): boolean {
  return !signedIn && pathname === "/" && (method === "GET" || method === "HEAD");
}

/** The one write a logged-out page may make: the client error report (`POST /api/client-error`, exact path). */
export function clientErrorOpen(pathname: string, method: string): boolean {
  return pathname === "/api/client-error" && method === "POST";
}

const NEWSLETTER_ROUTES = new Set([
  "/api/newsletter/subscribe",
  "/api/newsletter/confirm",
  "/api/newsletter/unsubscribe",
]);
const NEWSLETTER_PAGES = new Set(["/newsletter/confirm", "/newsletter/unsubscribe"]);

/**
 * The newsletter door a logged-out visitor may use: `POST` of exactly the three routes, `GET|HEAD` of the unsubscribe route (the mail header URI) and of exactly the two
 * mailed-link pages. String equality on the path and the method (no prefix, no case folding, no trailing slash): every
 * other method and every neighbour keeps the gate.
 */
export function newsletterOpen(pathname: string, method: string): boolean {
  if (pathname === "/api/newsletter/unsubscribe") return method === "POST" || method === "GET" || method === "HEAD";
  if (NEWSLETTER_ROUTES.has(pathname)) return method === "POST";
  if (NEWSLETTER_PAGES.has(pathname)) return method === "GET" || method === "HEAD";
  return false;
}

/** The tester request a logged-out visitor may send: `POST` of exactly this path, every other method and neighbour keeps the gate. */
export function testerRequestOpen(pathname: string, method: string): boolean {
  return pathname === "/api/tester-request" && method === "POST";
}

/** The demo door a logged-out visitor may use: `GET|HEAD` (is it open) and `POST` (ask for a link) of exactly this path; every other method and neighbour keeps the gate. */
export function demoRequestOpen(pathname: string, method: string): boolean {
  return pathname === "/api/demo/request" && (method === "GET" || method === "HEAD" || method === "POST");
}

/** The two mailed-link pages: the proxy gives them `Cache-Control: private, no-store` and `Referrer-Policy: no-referrer`. */
export function newsletterPage(pathname: string): boolean {
  return NEWSLETTER_PAGES.has(pathname);
}

/** Owner-only paths: a signed-in guest asking for one is sent to the item list. */
export function guestRedirect(pathname: string): string | null {
  const owner =
    pathname === "/" ||
    /^\/(?:sources|settings|guests)(?:\/|$)/.test(pathname) ||
    /^\/items\/[^/]+\/share(?:\/|$)/.test(pathname);
  return owner ? "/items" : null;
}

/** Paths a signed-in demo visitor is sent away from (the same set as a guest until the read-only views open). */
export function demoRedirect(pathname: string): string | null {
  const owner =
    pathname === "/" ||
    /^\/(?:sources|settings|guests)(?:\/|$)/.test(pathname) ||
    /^\/items\/[^/]+\/share(?:\/|$)/.test(pathname);
  return owner ? "/items" : null;
}
