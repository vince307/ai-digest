import { DIGEST } from "../../lib/client-error";
import { tagWord } from "./release";
import { portalLog, type LogDeps } from "./log";

const ROUTE_TYPES = new Set(["render", "route", "action", "proxy"]);
const ROUTE_PATH = /^\/[A-Za-z0-9_\[\]/.()@-]{0,100}$/;

/**
 * One `portal: request_error route=<type> path=<route> digest=<d|none> | <Name>` line for an unhandled request error.
 * Control-flow throws (redirect, notFound: digest `NEXT_...`) are skipped. Never prints the message or the request URL;
 * every value is validated against a fixed shape. Never throws.
 */
export function logRequestError(error: unknown, context: { routeType?: unknown; routePath?: unknown }, deps?: LogDeps): void {
  try {
    const raw = (error as { digest?: unknown } | null)?.digest;
    if (typeof raw === "string" && raw.startsWith("NEXT_")) return;
    const route = typeof context.routeType === "string" && ROUTE_TYPES.has(context.routeType) ? context.routeType : "other";
    const path = typeof context.routePath === "string" && ROUTE_PATH.test(context.routePath) ? context.routePath : "other";
    const digest = typeof raw === "string" && DIGEST.test(raw) ? raw : "none";
    portalLog("request_error", { detail: `route=${route} path=${path} digest=${digest} tag=${tagWord(deps?.env ?? process.env)}`, error }, deps);
  } catch {
    // never break the request
  }
}
