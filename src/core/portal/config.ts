import { isSingleAddress, readTransportConfig, type TransportConfig } from "../mail/smtp";

type Env = Record<string, string | undefined>;

export interface PortalConfig {
  transport: TransportConfig;
  loginEmail: string;
  publicUrl: string;
  secureCookie: boolean;
}

export interface SessionConfig {
  publicUrl: string;
  secureCookie: boolean;
}

/** Absolute `https://host[:port]` or loopback `http://`; no path beyond `/`, query, fragment or userinfo. */
function parsePublicUrl(raw: string | undefined): SessionConfig | null {
  const text = raw?.trim();
  if (!text || /[?#]/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.username !== "" || url.password !== "" || url.pathname !== "/") return null;
  const loopback = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (url.protocol === "https:") return { publicUrl: url.origin, secureCookie: true };
  if (url.protocol === "http:" && loopback) return { publicUrl: url.origin, secureCookie: false };
  return null;
}

/** Everything a link request needs; `problems` holds variable names only, never a value. */
export function readPortalConfig(env: Env): { ok: true; config: PortalConfig } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  const transport = readTransportConfig(env);
  if (!transport.ok) problems.push(...transport.problems);
  const email = env.PORTAL_LOGIN_EMAIL;
  if (email === undefined || email.trim() === "" || !isSingleAddress(email)) problems.push("PORTAL_LOGIN_EMAIL");
  const url = parsePublicUrl(env.PORTAL_PUBLIC_URL);
  if (url === null) problems.push("PORTAL_PUBLIC_URL");
  if (!transport.ok || problems.length > 0 || url === null) return { ok: false, problems };
  return { ok: true, config: { transport: transport.config, loginEmail: email!, ...url } };
}

/** What checking, confirming and ending a session needs: no SMTP name, so a broken mail variable never logs the owner out. */
export function readSessionConfig(env: Env): { ok: true; config: SessionConfig } | { ok: false; problems: string[] } {
  const problems: string[] = [];
  if (!env.AI_DIGEST_ROOT || env.AI_DIGEST_ROOT.trim() === "") problems.push("AI_DIGEST_ROOT");
  const url = parsePublicUrl(env.PORTAL_PUBLIC_URL);
  if (url === null) problems.push("PORTAL_PUBLIC_URL");
  if (url === null || problems.length > 0) return { ok: false, problems };
  return { ok: true, config: url };
}

export function sessionCookieName(secure: boolean): string {
  return secure ? "__Host-ai_digest_session" : "ai_digest_session";
}

/** The guest's own cookie: a separate name, so a guest token can never be read as an owner session and the caller class needs no store. */
export function guestCookieName(secure: boolean): string {
  return secure ? "__Host-ai_digest_guest" : "ai_digest_guest";
}

/** The public demo door is open only when `PORTAL_DEMO` is exactly `1` (a server-file switch; unset ships the door closed). */
export function demoEnabled(env: Env): boolean {
  return env.PORTAL_DEMO === "1";
}

/** The demo visitor's own cookie: a third name, so a demo token is never read as an owner or guest session. */
export function demoCookieName(secure: boolean): string {
  return secure ? "__Host-ai_digest_demo" : "ai_digest_demo";
}
