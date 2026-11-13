import { itemIdFromParam } from "./item-query";

/** The path `src/proxy.ts` rewrites an unknown item to: no route matches it, so Next answers 404 with the not-found UI. */
/** The request header the proxy sets on that rewrite so the not-found UI shows the item copy. */
export const ITEM_MISSING_HEADER = "x-ai-digest-item-missing";
export const ITEM_MISSING_PATH = "/items/missing.nf/x";

/**
 * What the proxy does with a signed-in request: `missing` (answer 404) for `/items/<one segment>` whose segment is not
 * a valid id or names no accepted item; `pass` for everything else, including an engine that cannot answer
 * (`unknown`: busy or unavailable must reach the page and show the engine state, never become a 404).
 */
export function itemRouteDecision(pathname: string, exists: (id: string) => "yes" | "no" | "unknown"): "pass" | "missing" {
  const m = /^\/items\/([^/]+)\/?$/.exec(pathname);
  // The rewrite target itself passes: the rewritten request meets the proxy again and must not loop.
  if (m === null || pathname === ITEM_MISSING_PATH) return "pass";
  const id = itemIdFromParam(m[1]);
  if (id === null) return "missing";
  return exists(id) === "no" ? "missing" : "pass";
}
