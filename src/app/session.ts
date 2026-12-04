import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { demoCookieName, guestCookieName, readSessionConfig, sessionCookieName } from "../core/portal/config";
import { sessionRole } from "../core/portal/login";
import type { Role } from "../core/portal/roles";

export type { Role };
export type SessionCookie = { name: string; value: string; secure: boolean };
export type Session = { role: Role; cookie: SessionCookie };

/** The role of the current request by its three cookies (owner, then guest, then demo), with the cookie that proved it; null fails closed. */
async function currentSession(): Promise<Session | null> {
  const cfg = readSessionConfig(process.env);
  if (!cfg.ok) return null;
  const secure = cfg.config.secureCookie;
  const jar = await cookies();
  const names = { owner: sessionCookieName(secure), guest: guestCookieName(secure), demo: demoCookieName(secure) };
  const tokens = {
    owner: jar.get(names.owner)?.value,
    guest: jar.get(names.guest)?.value,
    demo: jar.get(names.demo)?.value,
  };
  const role = sessionRole(process.env, tokens);
  if (role === null) return null;
  return { role, cookie: { name: names[role], value: tokens[role] ?? "", secure } };
}

/** Data access layer check: every owner page and Server Action calls this first; a guest or demo visitor is sent to the item list. */
export async function requireOwner(): Promise<SessionCookie> {
  const session = await currentSession();
  if (session === null) redirect("/login");
  if (session.role !== "owner") redirect("/items");
  return session.cookie;
}

/** The check of a page or action open to every signed-in role (the item list and page, `logout`). */
export async function requireReader(): Promise<Session> {
  const session = await currentSession();
  if (session === null) redirect("/login");
  return session;
}

/** The check of a page open to the owner and a demo visitor (the read-only views): a guest is sent to the item list. */
export async function requireViewer(): Promise<Session> {
  const session = await currentSession();
  if (session === null) redirect("/login");
  if (session.role === "guest") redirect("/items");
  return session;
}

/** The check of an action only a demo session may call: the owner goes to the dashboard, a guest to the item list. */
export async function requireDemo(): Promise<Session> {
  const session = await currentSession();
  if (session === null) redirect("/login");
  if (session.role === "owner") redirect("/");
  if (session.role === "guest") redirect("/items");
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

/** The route twin: the session, or the `Response` to return (401 without a session, 403 for a guest or demo visitor on an owner route). */
export async function routeSession(required: "owner" | "reader"): Promise<Session | Response> {
  const session = await currentSession();
  if (session === null)
    return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "no-store" } });
  if (required === "owner" && session.role !== "owner")
    return Response.json({ error: "forbidden" }, { status: 403, headers: { "cache-control": "no-store" } });
  return session;
}
