import { sessionCookieName } from "./config";

const NAMES = [sessionCookieName(true), sessionCookieName(false)];

/**
 * The caller class of a request by the presence of a session cookie (a non-empty value under either cookie name).
 * It never reads the value further and opens no store, so a broken `portal.db` cannot turn the owner into `anon`.
 * A forged cookie counts as `owner`. Never throws.
 */
export function callerFromCookieHeader(header: string | string[] | undefined | null): "owner" | "anon" {
  try {
    if (typeof header !== "string") return "anon";
    for (const part of header.split(";")) {
      const eq = part.indexOf("=");
      if (eq < 0) continue;
      if (NAMES.includes(part.slice(0, eq).trim()) && part.slice(eq + 1).trim() !== "") return "owner";
    }
  } catch {
    // classing must never break a request
  }
  return "anon";
}
