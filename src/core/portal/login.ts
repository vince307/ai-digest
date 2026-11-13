import { existsSync } from "node:fs";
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
import { logConfigProblems, portalLog } from "./log";

type Env = Record<string, string | undefined>;

export interface LoginDeps {
  openPortalDb?: (env: Env) => Db;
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
const logDeps = (deps: LoginDeps) => ({ now: deps.now, logError: errOut(deps) });
const SAFE_CODE = /^[A-Z][A-Z0-9_]{0,40}$/;
const pick = (v: unknown, re: RegExp): string => (typeof v === "string" && re.test(v) ? v : "none");

const isBusy = (e: unknown) => {
  const code = (e as { code?: unknown })?.code;
  return typeof code === "string" && (code.startsWith("SQLITE_BUSY") || code.startsWith("SQLITE_LOCKED"));
};

type Opened = { db: Db } | { failure: "busy" | "unavailable" };

/** One `portal.db` handle per process and path (follow-up 6): opened and migrated once, never closed by a request. */
let shared: { path: string; db: Db } | null = null;

/** Closes and forgets the shared handle (tests, and after a database error). */
export function closePortalHandle(): void {
  const old = shared;
  shared = null;
  try {
    old?.db.close();
  } catch {
    // a handle that cannot close is dropped all the same
  }
}

/** Opens the portal db once; never throws (fail closed). A failed open is never cached. Only the error name and code are logged. */
function open(env: Env, deps: LoginDeps): Opened {
  const path = portalDbPath(env);
  if (path === null) return { failure: "unavailable" };
  if (shared !== null && shared.path === path && (deps.openPortalDb !== undefined || existsSync(path))) return { db: shared.db };
  closePortalHandle();
  try {
    const db = (deps.openPortalDb ?? openPortalDb)(env);
    shared = { path, db };
    return { db };
  } catch (e) {
    portalLog("db=unavailable", { error: e }, logDeps(deps));
    return { failure: isBusy(e) ? "busy" : "unavailable" };
  }
}

/** A statement failed on the shared handle: busy keeps it, anything else drops it so the next request reopens. */
function failed(e: unknown): void {
  if (!isBusy(e)) closePortalHandle();
}

export async function requestLoginLink(env: Env, input: { next?: string }, deps: LoginDeps = {}): Promise<LinkResult> {
  const done = (result: LinkResult): LinkResult => {
    out(deps)(`portal: login_link result=${result}`);
    return result;
  };
  const cfg = readPortalConfig(env);
  if (!cfg.ok || portalDbPath(env) === null) {
    const problems = cfg.ok ? [] : cfg.problems;
    logConfigProblems(portalDbPath(env) === null ? [...problems, "AI_DIGEST_ROOT"] : problems, logDeps(deps));
    return done("not_configured");
  }
  const now = (deps.now ?? (() => new Date()))();
  const opened = open(env, deps);
  if (!("db" in opened)) return done(opened.failure === "busy" ? "busy" : "failed");

  let token: string;
  try {
    pruneExpired(opened.db, now);
    if (recordLinkRequest(opened.db, now) === "throttled") return done("throttled");
    token = issueLoginToken(opened.db, now);
  } catch (e) {
    portalLog("login_link db error", { error: e }, logDeps(deps));
    failed(e);
    return done(isBusy(e) ? "busy" : "failed");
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
    const f = e as { code?: unknown; responseCode?: unknown; command?: unknown };
    const command = typeof f.command === "string" ? (f.command.trim().split(/\s+/)[0] ?? "") : "";
    portalLog(
      "login_link send failed",
      {
        detail: `code=${pick(f.code, SAFE_CODE)} response=${typeof f.responseCode === "number" && /^\d{3}$/.test(String(f.responseCode)) ? f.responseCode : "none"} command=${pick(command, /^[A-Z]{2,10}$/)}`,
        tail: redact(`${name}: ${message}`.slice(0, 200)),
      },
      logDeps(deps),
    );
    return done("failed");
  }
  return done("sent");
}

export function confirmLoginLink(env: Env, token: string, deps: LoginDeps = {}): ConfirmResult {
  let unavailable = false;
  const done = (r: ConfirmResult): ConfirmResult => {
    const word = r.ok ? "ok" : r.reason === "busy" && unavailable ? "unavailable" : r.reason;
    out(deps)(`portal: login_confirm result=${word}`);
    return r;
  };
  const session = readSessionConfig(env);
  if (!session.ok) {
    logConfigProblems(session.problems, logDeps(deps));
    return done({ ok: false, reason: "not_configured" });
  }
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) {
    return done({ ok: false, reason: "invalid" });
  }
  const opened = open(env, deps);
  if (!("db" in opened)) {
    unavailable = opened.failure === "unavailable";
    return done({ ok: false, reason: "busy" });
  }
  try {
    const sessionToken = consumeLoginToken(opened.db, token, (deps.now ?? (() => new Date()))());
    if (sessionToken === null) return done({ ok: false, reason: "invalid" });
    return done({ ok: true, sessionToken, maxAgeSeconds: SESSION_DAYS * 24 * 3600 });
  } catch (e) {
    portalLog("login_confirm db error", { error: e }, logDeps(deps));
    failed(e);
    unavailable = !isBusy(e);
    return done({ ok: false, reason: "busy" });
  }
}

/** True only for a live session; any configuration or database problem is false (fail closed). */
export function hasSession(env: Env, token: string, deps: LoginDeps = {}): boolean {
  const cfg = readSessionConfig(env);
  if (!cfg.ok) {
    logConfigProblems(cfg.problems, logDeps(deps));
    return false;
  }
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return false;
  const opened = open(env, deps);
  if (!("db" in opened)) return false;
  try {
    return findSession(opened.db, token, (deps.now ?? (() => new Date()))());
  } catch (e) {
    portalLog("session_check db error", { error: e }, logDeps(deps));
    failed(e);
    return false;
  }
}

export function endSession(env: Env, token: string, deps: LoginDeps = {}): void {
  if (!readSessionConfig(env).ok || typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return;
  const opened = open(env, deps);
  if (!("db" in opened)) return;
  try {
    deleteSession(opened.db, token);
  } catch (e) {
    portalLog("logout db error", { error: e }, logDeps(deps));
    failed(e);
    // fail closed: the cookie is cleared by the caller either way
  }
}
