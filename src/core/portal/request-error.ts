import { DIGEST } from "../../lib/client-error";
import { tagWord } from "./release";
import { portalLog, type LogDeps } from "./log";

const ROUTE_TYPES = new Set(["render", "route", "action", "proxy", "process"]);
const ROUTE_PATH = /^\/[A-Za-z0-9_\[\]/.()@-]{0,100}$/;

/**
 * One `portal: request_error route=<type> path=<route> digest=<d|none> | <Name>` line for an unhandled request error.
 * Control-flow throws (redirect, notFound: digest `NEXT_...`) are skipped. Never prints the message or the request URL;
 * every value is validated against a fixed shape. Never throws.
 */
export function logRequestError(error: unknown, context: { routeType?: unknown; routePath?: unknown }, deps?: LogDeps, caller?: "owner" | "guest" | "anon"): void {
  try {
    const raw = (error as { digest?: unknown } | null)?.digest;
    if (typeof raw === "string" && raw.startsWith("NEXT_")) return;
    const route = typeof context.routeType === "string" && ROUTE_TYPES.has(context.routeType) ? context.routeType : "other";
    const path = typeof context.routePath === "string" && ROUTE_PATH.test(context.routePath) ? context.routePath : "other";
    const digest = typeof raw === "string" && DIGEST.test(raw) ? raw : "none";
    portalLog("request_error", { detail: `route=${route} path=${path} digest=${digest} tag=${tagWord(deps?.env ?? process.env)}${caller ? ` caller=${caller === "owner" || caller === "guest" ? caller : "anon"}` : ""}`, error }, deps);
  } catch {
    // never break the request
  }
}

/**
 * One `portal: request_error route=process path=<uncaught|rejection> digest=none tag=<w> | <Name CODE>` line for an error
 * outside any request. No message, no stack, no caller word. Never throws.
 */
export function logProcessError(kind: "uncaught" | "rejection", error: unknown, deps?: LogDeps): void {
  try {
    const path = kind === "uncaught" ? "uncaught" : "rejection";
    portalLog("request_error", { detail: `route=process path=${path} digest=none tag=${tagWord(deps?.env ?? process.env)}`, error }, deps);
  } catch {
    // never break the process
  }
}
