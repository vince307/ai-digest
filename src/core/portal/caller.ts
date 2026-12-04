import { demoCookieName, guestCookieName, sessionCookieName } from "./config";
import type { Role } from "./roles";

export type Caller = Role | "anon";

const OWNER_NAMES = [sessionCookieName(true), sessionCookieName(false)];
const GUEST_NAMES = [guestCookieName(true), guestCookieName(false)];
const DEMO_NAMES = [demoCookieName(true), demoCookieName(false)];

/**
 * The caller class of a request by the presence of a session cookie (a non-empty value under either cookie name).
 * It never reads the value further and opens no store, so a broken `portal.db` cannot turn the owner into `anon`.
 * A forged cookie counts as its class; the owner cookie wins over the guest cookie, which wins over the demo cookie. Never throws.
 */
export function callerFromCookieHeader(header: string | string[] | undefined | null): Caller {
  let guest = false;
  let demo = false;
  try {
    if (typeof header !== "string") return "anon";
    for (const part of header.split(";")) {
      const eq = part.indexOf("=");
      if (eq < 0) continue;
      const name = part.slice(0, eq).trim();
      if (part.slice(eq + 1).trim() === "") continue;
      if (OWNER_NAMES.includes(name)) return "owner";
      if (GUEST_NAMES.includes(name)) guest = true;
      if (DEMO_NAMES.includes(name)) demo = true;
    }
  } catch {
    // classing must never break a request
  }
  return guest ? "guest" : demo ? "demo" : "anon";
}
