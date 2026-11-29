import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { guestCookieName, readSessionConfig, sessionCookieName } from "../core/portal/config";
import { sessionRole } from "../core/portal/login";

export type Role = "owner" | "guest";
export type SessionCookie = { name: string; value: string; secure: boolean };
export type Session = { role: Role; cookie: SessionCookie };

/** The owner session cookie name and value (empty when absent or the portal is not configured). */
export async function readSessionCookie(): Promise<SessionCookie | null> {
  const cfg = readSessionConfig(process.env);
  if (!cfg.ok) return null;
  const name = sessionCookieName(cfg.config.secureCookie);
  const value = (await cookies()).get(name)?.value ?? "";
  return { name, value, secure: cfg.config.secureCookie };
}

/** The role of the current request by its two cookies (owner wins), with the cookie that proved it; null fails closed. */
async function currentSession(): Promise<Session | null> {
  const cfg = readSessionConfig(process.env);
  if (!cfg.ok) return null;
  const secure = cfg.config.secureCookie;
  const jar = await cookies();
  const ownerName = sessionCookieName(secure);
  const guestName = guestCookieName(secure);
  const owner = jar.get(ownerName)?.value;
  const guest = jar.get(guestName)?.value;
  const role = sessionRole(process.env, { owner, guest });
  if (role === null) return null;
  return role === "owner"
    ? { role, cookie: { name: ownerName, value: owner ?? "", secure } }
    : { role, cookie: { name: guestName, value: guest ?? "", secure } };
}

/** Data access layer check: every owner page and Server Action calls this first; a guest is sent to the item list. */
export async function requireOwner(): Promise<SessionCookie> {
  const session = await currentSession();
  if (session === null) redirect("/login");
  if (session.role !== "owner") redirect("/items");
  return session.cookie;
}

/** The check of a page or action open to both roles (the item list and page, `logout`). */
export async function requireReader(): Promise<Session> {
  const session = await currentSession();
  if (session === null) redirect("/login");
  return session;
}

/**
 * The role for a screen that renders without a guard of its own (the 404 pages): the session's role, and the reader set
 * (`guest`) for anyone else or on any fault, so the nav of a not-found screen never offers an owner link to a stranger.
 */
export async function shellRole(): Promise<Role> {
  try {
    return (await currentSession())?.role ?? "guest";
  } catch {
    return "guest";
  }
}

/** The route twin: the session, or the `Response` to return (401 without a session, 403 for a guest on an owner route). */
export async function routeSession(required: "owner" | "reader"): Promise<Session | Response> {
  const session = await currentSession();
  if (session === null)
    return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "no-store" } });
  if (required === "owner" && session.role !== "owner")
    return Response.json({ error: "forbidden" }, { status: 403, headers: { "cache-control": "no-store" } });
  return session;
}
