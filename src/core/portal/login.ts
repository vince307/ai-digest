import {
  SESSION_DAYS,
  LOGIN_TOKEN_TTL_MIN,
  consumeLoginToken,
  deleteSession,
  findSession,
  issueLoginToken,
  openPortalDb,
  portalDbPath,
  pruneExpired,
  recordLinkRequest,
} from "../db/portal-auth";
import type { Db } from "../db/open";
import { composeLoginMail } from "../mail/login-mail";
import { createTransport, redactor, type MailTransport, type TransportConfig } from "../mail/smtp";
import { readPortalConfig, readSessionConfig } from "./config";

type Env = Record<string, string | undefined>;

export interface LoginDeps {
  now?: () => Date;
  createTransport?: (config: TransportConfig) => MailTransport;
  log?: (line: string) => void;
  logError?: (line: string) => void;
}

export type LinkResult = "sent" | "throttled" | "not_configured" | "failed" | "busy";
export type ConfirmResult =
  | { ok: true; sessionToken: string; maxAgeSeconds: number }
  | { ok: false; reason: "invalid" | "not_configured" | "busy" };

const MAX_TOKEN_LENGTH = 200;

const NEXT_BASE = "http://portal.invalid";

/**
 * A same-site path only: one leading `/`, no `//`, no backslash, no control characters; anything else is `/`.
 * The path is judged and returned in its normalised form: the router resolves dot segments, so `/.//evil` would
 * become the protocol-relative `//evil` and leave the portal.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 500) return "/";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || /[\u0000-\u001f\u007f]/.test(raw)) return "/";
  let url: URL;
  try {
    url = new URL(raw, NEXT_BASE);
  } catch {
    return "/";
  }
  const path = `${url.pathname}${url.search}${url.hash}`;
  if (url.origin !== NEXT_BASE || !path.startsWith("/") || path.startsWith("//")) return "/";
  return path;
}

const out = (deps: LoginDeps) => deps.log ?? ((l: string) => console.log(l));
const errOut = (deps: LoginDeps) => deps.logError ?? ((l: string) => console.error(l));

const isBusy = (e: unknown) => {
  const code = (e as { code?: unknown })?.code;
  return typeof code === "string" && (code.startsWith("SQLITE_BUSY") || code.startsWith("SQLITE_LOCKED"));
};

type Opened = { db: Db } | { failure: "busy" | "unavailable" };

/** Opens the portal db; never throws (fail closed). Only the error name and code are logged. */
function open(env: Env, deps: LoginDeps): Opened {
  if (portalDbPath(env) === null) return { failure: "unavailable" };
  try {
    return { db: openPortalDb(env) };
  } catch (e) {
    const code = (e as { code?: unknown })?.code;
    const name = e instanceof Error ? e.name : "Error";
    errOut(deps)(`portal: db=unavailable | ${name}${typeof code === "string" ? ` ${code}` : ""}`);
    return { failure: isBusy(e) ? "busy" : "unavailable" };
  }
}

export async function requestLoginLink(env: Env, input: { next?: string }, deps: LoginDeps = {}): Promise<LinkResult> {
  const done = (result: LinkResult): LinkResult => {
    out(deps)(`portal: login_link result=${result}`);
    return result;
  };
  const cfg = readPortalConfig(env);
  if (!cfg.ok || portalDbPath(env) === null) return done("not_configured");
  const now = (deps.now ?? (() => new Date()))();
  const opened = open(env, deps);
  if (!("db" in opened)) return done(opened.failure === "busy" ? "busy" : "failed");

  let token: string;
  try {
    pruneExpired(opened.db, now);
    if (recordLinkRequest(opened.db, now) === "throttled") return done("throttled");
    token = issueLoginToken(opened.db, now);
  } catch (e) {
    errOut(deps)(`portal: login_link db error | ${e instanceof Error ? e.name : "Error"}`);
    return done(isBusy(e) ? "busy" : "failed");
  } finally {
    opened.db.close();
  }

  // The transaction is committed; the mail goes out with no database handle open.
  const next = safeNextPath(input.next);
  const link = `${cfg.config.publicUrl}/login/verify?token=${token}${next === "/" ? "" : `&next=${encodeURIComponent(next)}`}`;
  const mail = composeLoginMail({ link, ttlMinutes: LOGIN_TOKEN_TTL_MIN });
  const redact = redactor({ ...cfg.config.transport, to: cfg.config.loginEmail });
  try {
    const transport = (deps.createTransport ?? createTransport)(cfg.config.transport);
    await transport.sendMail({ from: cfg.config.transport.from, to: cfg.config.loginEmail, ...mail });
  } catch (e) {
    const name = e instanceof Error ? e.name : "Error";
    const message = e instanceof Error ? e.message : "";
    errOut(deps)(`portal: login_link send failed | ${redact(`${name}: ${message}`.slice(0, 200))}`);
    return done("failed");
  }
  return done("sent");
}

export function confirmLoginLink(env: Env, token: string, deps: LoginDeps = {}): ConfirmResult {
  const done = (r: ConfirmResult): ConfirmResult => {
    out(deps)(`portal: login_confirm result=${r.ok ? "ok" : r.reason === "invalid" ? "invalid" : r.reason}`);
    return r;
  };
  if (!readSessionConfig(env).ok) return done({ ok: false, reason: "not_configured" });
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return done({ ok: false, reason: "invalid" });
  }
  const opened = open(env, deps);
  if (!("db" in opened)) return done({ ok: false, reason: "busy" });
  try {
    const session = consumeLoginToken(opened.db, token, (deps.now ?? (() => new Date()))());
    if (session === null) return done({ ok: false, reason: "invalid" });
    return done({ ok: true, sessionToken: session, maxAgeSeconds: SESSION_DAYS * 24 * 3600 });
  } catch {
    return done({ ok: false, reason: "busy" });
  } finally {
    opened.db.close();
  }
}

/** True only for a live session; any configuration or database problem is false (fail closed). */
export function hasSession(env: Env, token: string, deps: LoginDeps = {}): boolean {
  if (!readSessionConfig(env).ok || typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return false;
  }
  const opened = open(env, deps);
  if (!("db" in opened)) return false;
  try {
    return findSession(opened.db, token, (deps.now ?? (() => new Date()))());
  } catch {
    return false;
  } finally {
    opened.db.close();
  }
}

export function endSession(env: Env, token: string, deps: LoginDeps = {}): void {
  if (!readSessionConfig(env).ok || typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return;
  const opened = open(env, deps);
  if (!("db" in opened)) return;
  try {
    deleteSession(opened.db, token);
  } catch {
    // fail closed: the cookie is cleared by the caller either way
  } finally {
    opened.db.close();
  }
}
