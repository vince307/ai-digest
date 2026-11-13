import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hasSession } from "../core/portal/login";
import { readSessionConfig, sessionCookieName } from "../core/portal/config";

/** The current session cookie name and value (empty when absent or the portal is not configured). */
export async function readSessionCookie(): Promise<{ name: string; value: string; secure: boolean } | null> {
  const cfg = readSessionConfig(process.env);
  if (!cfg.ok) return null;
  const name = sessionCookieName(cfg.config.secureCookie);
  const value = (await cookies()).get(name)?.value ?? "";
  return { name, value, secure: cfg.config.secureCookie };
}

/** Data access layer check: every Server Action except the two login ones calls this first. */
export async function requireSession(): Promise<{ name: string; value: string; secure: boolean }> {
  const cookie = await readSessionCookie();
  if (cookie === null || cookie.value === "" || !hasSession(process.env, cookie.value)) redirect("/login");
  return cookie;
}
