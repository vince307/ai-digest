import { NextResponse, type NextRequest } from "next/server";
import { hasSession, safeNextPath } from "./core/portal/login";
import { readSessionConfig, sessionCookieName } from "./core/portal/config";
import { logConfigProblems } from "./core/portal/log";

// Paths that answer without a session: the login flow (its Server Action POSTs go to the same paths) and the
// loopback liveness endpoint (Caddy answers 404 for it publicly). Everything else needs a live session.
const OPEN_PATHS = new Set(["/login", "/login/verify", "/api/health", "/api/health/ready"]);

// Next rewrites a same-host redirect to a relative Location, so the loopback origin behind the reverse proxy never leaks.
const redirectTo = (request: NextRequest, location: string) =>
  NextResponse.redirect(new URL(location, request.url), 307);

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const cfg = readSessionConfig(process.env);
  if (!cfg.ok) logConfigProblems(cfg.problems);
  const token = cfg.ok ? (request.cookies.get(sessionCookieName(cfg.config.secureCookie))?.value ?? "") : "";
  const signedIn = token !== "" && hasSession(process.env, token);

  if (pathname === "/login") {
    return signedIn ? redirectTo(request, "/") : NextResponse.next();
  }
  if (OPEN_PATHS.has(pathname) || signedIn) return NextResponse.next();

  if (pathname === "/api" || pathname.startsWith("/api/")) return new NextResponse(null, { status: 401 });
  const next = safeNextPath(`${pathname}${search}`);
  return redirectTo(request, next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`);
}

export const config = {
  matcher: ["/((?!_next/static/|_next/image/?|icon\\.svg$|reading-desk-mark\\.svg$|fonts/).*)"],
};
