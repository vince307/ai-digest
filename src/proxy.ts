import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath, sessionRole } from "./core/portal/login";
import { demoCookieName, guestCookieName, readSessionConfig, sessionCookieName } from "./core/portal/config";
import { logConfigProblems } from "./core/portal/log";
import { ITEM_MISSING_HEADER, ITEM_MISSING_PATH, itemRouteDecision } from "./core/status/item-route";
import { itemExists } from "./core/status/items";
import {
  LANDING_HEADER,
  LANDING_PATH,
  clientErrorOpen,
  demoRedirect,
  guestRedirect,
  landingRewrite,
  newsletterOpen,
  testerRequestOpen,
  demoRequestOpen,
  newsletterPage,
} from "./core/portal/gate";

// Paths that answer without a session: the login flow (its Server Action POSTs go to the same paths) and the
// loopback liveness endpoint (Caddy answers 404 for it publicly). A logged-out GET or HEAD of exactly `/` gets the
// static landing by rewrite (`landingRewrite`), and a logged-out `POST /api/client-error` reaches its route
// (`clientErrorOpen`; the route validates and rate-limits it). Everything else needs a live session.
const OPEN_PATHS = new Set(["/login", "/login/verify", "/api/health", "/api/health/ready"]);

// Next rewrites a same-host redirect to a relative Location, so the loopback origin behind the reverse proxy never leaks.
const redirectTo = (request: NextRequest, location: string) =>
  NextResponse.redirect(new URL(location, request.url), 307);

// The item-missing header is the proxy's own signal to the not-found UI; one sent by the client is dropped, so only
// the proxy's rewrite below can choose the item copy (impl-review F2).
const pass = (request: NextRequest) => {
  // The rewrite target keeps it, because the rewritten request meets the proxy again (`itemRouteDecision`).
  if (!request.headers.has(ITEM_MISSING_HEADER) || request.nextUrl.pathname === ITEM_MISSING_PATH) {
    return NextResponse.next();
  }
  const headers = new Headers(request.headers);
  headers.delete(ITEM_MISSING_HEADER);
  return NextResponse.next({ request: { headers } });
};

// The mailed-link pages hold a capability in their query: no cache keeps them and no Referer leaks it, for every caller.
export function proxy(request: NextRequest) {
  const response = decide(request);
  if (newsletterPage(request.nextUrl.pathname)) {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  return response;
}

function decide(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const cfg = readSessionConfig(process.env);
  if (!cfg.ok) logConfigProblems(cfg.problems);
  // Any role is a signed-in request here (a guest or demo visitor never gets the landing); the per-entry guards are the real gate.
  const role = cfg.ok
    ? sessionRole(process.env, {
        owner: request.cookies.get(sessionCookieName(cfg.config.secureCookie))?.value,
        guest: request.cookies.get(guestCookieName(cfg.config.secureCookie))?.value,
        demo: request.cookies.get(demoCookieName(cfg.config.secureCookie))?.value,
      })
    : null;
  const signedIn = role !== null;

  if (pathname === "/login") {
    return signedIn ? redirectTo(request, role === "guest" ? "/items" : "/") : pass(request);
  }
  if (signedIn) {
    // Defence in depth: the owner pages answer a guest with a redirect of their own (`requireOwner`); a demo visitor is turned away
    // here only from the share page, the read-only pages admit it through `requireViewer`.
    const away = role === "guest" ? guestRedirect(pathname) : role === "demo" ? demoRedirect(pathname) : null;
    if (away !== null) return redirectTo(request, away);
    // Under Cache Components a page-level notFound() keeps status 200 (Next docs, loading.md "Status codes"), so the
    // 404 for an unknown or malformed item id is decided here, only for a signed-in request (no existence oracle).
    const decision = itemRouteDecision(pathname, (id) => itemExists(process.env, id, new Date()));
    if (decision === "missing") {
      // Clone the request URL (not `new URL(…, request.url)`): the standalone server's own origin must stay internal.
      const url = request.nextUrl.clone();
      url.pathname = ITEM_MISSING_PATH;
      url.search = "";
      // No route matches the target, so Next answers 404 with the app's not-found UI; the header tells it which copy.
      const headers = new Headers(request.headers);
      headers.set(ITEM_MISSING_HEADER, "1");
      return NextResponse.rewrite(url, { request: { headers } });
    }
    return pass(request);
  }
  if (landingRewrite(pathname, request.method, signedIn)) {
    // Same rule as the item rewrite: clone the request URL so the standalone server's origin stays internal.
    const url = request.nextUrl.clone();
    url.pathname = LANDING_PATH;
    url.search = "";
    const headers = new Headers(request.headers);
    headers.set(LANDING_HEADER, "1");
    const response = NextResponse.rewrite(url, { request: { headers } });
    // One URL serves two audiences: no shared cache may keep the landing for the owner (or a dashboard for anyone).
    // The proxy's header wins over the prerender's `s-maxage` (send-payload.js sets it only when none is present).
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  // The rewritten request meets the proxy again; only the marked one may reach the landing path.
  if (pathname === LANDING_PATH && request.headers.get(LANDING_HEADER) === "1") return pass(request);
  if (OPEN_PATHS.has(pathname)) return pass(request);
  // A logged-out page may report a client error; the route validates and rate-limits it (anon). Other methods keep the 401.
  if (clientErrorOpen(pathname, request.method)) return pass(request);
  // The newsletter door: exactly six method+path pairs (`newsletterOpen`: three POST routes, `GET|HEAD` of the unsubscribe route and of the two pages); the routes validate, cap and answer fixed words.
  if (newsletterOpen(pathname, request.method)) return pass(request);
  // The tester request: exactly `POST /api/tester-request` (`testerRequestOpen`); the route validates, caps and answers fixed words.
  if (testerRequestOpen(pathname, request.method)) return pass(request);
  // The demo door: exactly `GET|HEAD|POST /api/demo/request` (`demoRequestOpen`); the route answers open/closed, validates, caps and answers fixed words.
  if (demoRequestOpen(pathname, request.method)) return pass(request);

  if (pathname === "/api" || pathname.startsWith("/api/")) return new NextResponse(null, { status: 401 });
  const next = safeNextPath(`${pathname}${search}`);
  return redirectTo(request, next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`);
}

export const config = {
  matcher: ["/((?!_next/static/|_next/image/?|icon\\.svg$|fonts/).*)"],
};
