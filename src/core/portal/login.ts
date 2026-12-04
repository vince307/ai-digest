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
import {
  consumeGuestToken,
  deleteGuestSession,
  findGuestSession,
  guestLinkAllowed,
  dropGuestsHandle,
  guestsDbPath,
  issueGuestLoginToken,
  listGuests,
  openGuestsWriter,
  pruneGuests,
  recordGuestLinkRequest,
  GUEST_SESSION_DAYS,
} from "../db/guests";
import {
  DEMO_SESSION_DAYS,
  consumeToken as consumeDemoToken,
  demoDbPath,
  dropDemoHandle,
  endSession as deleteDemoSession,
  openDemoWriter,
  sessionContact as demoSessionContact,
} from "../db/demo";
import type { Db } from "../db/open";
import { isBusyCode } from "../db/read-only";
import { composeLoginMail } from "../mail/login-mail";
import { normaliseGuestAddress } from "../guests/address";
import { createTransport, redactor, type MailTransport, type TransportConfig } from "../mail/smtp";
import { readPortalConfig, readSessionConfig } from "./config";
import type { Role } from "./roles";
import { logConfigProblems, portalLog } from "./log";

type Env = Record<string, string | undefined>;

export interface LoginDeps {
  openPortalDb?: (env: Env) => Db;
  openGuestsDb?: (env: Env) => Db;
  openDemoDb?: (env: Env) => Db;
  now?: () => Date;
  createTransport?: (config: TransportConfig) => MailTransport;
  log?: (line: string) => void;
  logError?: (line: string) => void;
}

export type LinkResult = "sent" | "throttled" | "not_configured" | "failed" | "busy";
export type ConfirmResult =
  | { ok: true; role: Role; sessionToken: string; maxAgeSeconds: number }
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
  return typeof code === "string" && isBusyCode(code);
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

/**
 * A guest-store statement failed: one `guests_db=error op=<w> | Name CODE` line (the owner words stay for the owner
 * store) and a non-busy fault drops only the guests handle, never the owner's `portal.db` one.
 */
function guestsFailed(env: Env, op: "session" | "confirm" | "link" | "logout", e: unknown, deps: LoginDeps): void {
  portalLog("guests_db=error", { detail: `op=${op}`, error: e }, logDeps(deps));
  if (!isBusy(e)) dropGuestsHandle(env);
}

/** A demo-store statement failed: one `demo_db=error op=<w> | Name CODE` line; a non-busy fault drops only the demo handle. */
function demoFailed(env: Env, op: "session" | "confirm" | "logout", e: unknown, deps: LoginDeps): void {
  portalLog("demo_db=error", { detail: `op=${op}`, error: e }, logDeps(deps));
  if (!isBusy(e)) dropDemoHandle(env);
}

export async function requestLoginLink(env: Env, input: { next?: string }, deps: LoginDeps = {}): Promise<LinkResult> {
  return requestOwnerLink(env, input, deps, "");
}

/** The owner's link path; `roleWord` is ` role=owner` when the owner typed the address, empty for the empty field (today's line). */
async function requestOwnerLink(env: Env, input: { next?: string }, deps: LoginDeps, roleWord: string): Promise<LinkResult> {
  const done = (result: LinkResult): LinkResult => {
    out(deps)(`portal: login_link result=${result}${roleWord}`);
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
    out(deps)(`portal: login_confirm result=${word}${r.ok && r.role !== "owner" ? ` role=${r.role}` : ""}`);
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
  const now = (deps.now ?? (() => new Date()))();
  try {
    const sessionToken = consumeLoginToken(opened.db, token, now);
    if (sessionToken !== null) return done({ ok: true, role: "owner", sessionToken, maxAgeSeconds: SESSION_DAYS * 24 * 3600 });
  } catch (e) {
    portalLog("login_confirm db error", { error: e }, logDeps(deps));
    failed(e);
    unavailable = !isBusy(e);
    return done({ ok: false, reason: "busy" });
  }
  // Not an owner token: the guest store, only when it exists (a guest token cannot exist before it).
  try {
    const guests = openGuests(env, deps);
    const guest = guests === null ? null : consumeGuestToken(guests, token, now);
    if (guest !== null) return done({ ok: true, role: "guest", sessionToken: guest.session, maxAgeSeconds: GUEST_SESSION_DAYS * 24 * 3600 });
  } catch (e) {
    guestsFailed(env, "confirm", e, deps);
    unavailable = !isBusy(e);
    return done({ ok: false, reason: "busy" });
  }
  // Not a guest token either: the demo store, only when it exists.
  try {
    const demo = openDemo(env, deps);
    const hit = demo === null ? "invalid" : consumeDemoToken(demo, token, now);
    if (hit === "invalid") return done({ ok: false, reason: "invalid" });
    return done({ ok: true, role: "demo", sessionToken: hit.sessionToken, maxAgeSeconds: DEMO_SESSION_DAYS * 24 * 3600 });
  } catch (e) {
    demoFailed(env, "confirm", e, deps);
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

/** The guest store's handle, or null when `guests.db` does not exist yet (nothing to look up; the file is never created here). */
function openGuests(env: Env, deps: LoginDeps): Db | null {
  const path = guestsDbPath(env);
  if (path === null || (deps.openGuestsDb === undefined && !existsSync(path))) return null;
  return (deps.openGuestsDb ?? openGuestsWriter)(env);
}

/** The demo store's handle, or null when `demo.db` does not exist yet (the file is never created here). */
function openDemo(env: Env, deps: LoginDeps): Db | null {
  const path = demoDbPath(env);
  if (path === null || (deps.openDemoDb === undefined && !existsSync(path))) return null;
  return (deps.openDemoDb ?? openDemoWriter)(env);
}

export interface AddressLinkOutcome {
  /** For the journal only; the caller never shows it (no address oracle). */
  result: LinkResult | "ignored";
  role: "owner" | "guest" | "none";
}

/**
 * A link request with a typed address: the owner's address takes today's owner path, an eligible guest gets a link in
 * the guest store, anything else is ignored. One `portal: login_link` line, never an address.
 */
export async function requestLinkForAddress(
  env: Env,
  input: { next?: string; address: string },
  deps: LoginDeps = {},
): Promise<AddressLinkOutcome> {
  const line = (result: string, role: AddressLinkOutcome["role"]) => out(deps)(`portal: login_link result=${result} role=${role}`);
  const cfg = readPortalConfig(env);
  if (!cfg.ok || portalDbPath(env) === null) {
    const problems = cfg.ok ? [] : cfg.problems;
    logConfigProblems(portalDbPath(env) === null ? [...problems, "AI_DIGEST_ROOT"] : problems, logDeps(deps));
    line("not_configured", "none");
    return { result: "not_configured", role: "none" };
  }
  const address = normaliseGuestAddress(input.address);
  if (address === null) {
    line("ignored", "none");
    return { result: "ignored", role: "none" };
  }
  if (address === cfg.config.loginEmail.trim().toLowerCase()) {
    return { result: await requestOwnerLink(env, { next: input.next }, deps, " role=owner"), role: "owner" };
  }

  const now = (deps.now ?? (() => new Date()))();
  let token: string;
  let role: AddressLinkOutcome["role"] = "none";
  try {
    const db = openGuests(env, deps);
    const guest = db === null ? undefined : listGuests(db, now).find((g) => g.address === address);
    if (db === null || guest === undefined || (guest.status !== "active" && guest.status !== "invited")) {
      line("ignored", "none");
      return { result: "ignored", role: "none" };
    }
    role = "guest";
    pruneGuests(db, now);
    if (!guestLinkAllowed(db, guest.id, now)) {
      line("throttled", "guest");
      return { result: "throttled", role: "guest" };
    }
    token = issueGuestLoginToken(db, guest.id, now);
    recordGuestLinkRequest(db, guest.id, now);
  } catch (e) {
    guestsFailed(env, "link", e, deps);
    line(isBusy(e) ? "busy" : "failed", role);
    return { result: isBusy(e) ? "busy" : "failed", role };
  }

  const next = safeNextPath(input.next);
  const link = `${cfg.config.publicUrl}/login/verify?token=${token}${next === "/" ? "" : `&next=${encodeURIComponent(next)}`}`;
  const mail = composeLoginMail({ link, ttlMinutes: LOGIN_TOKEN_TTL_MIN });
  try {
    const transport = (deps.createTransport ?? createTransport)(cfg.config.transport);
    await transport.sendMail({ from: cfg.config.transport.from, to: address, ...mail });
  } catch (e) {
    const f = e as { code?: unknown; responseCode?: unknown; command?: unknown };
    const command = typeof f.command === "string" ? (f.command.trim().split(/\s+/)[0] ?? "") : "";
    // No tail: an SMTP reply can echo the recipient in a form the redactor misses.
    portalLog(
      "login_link send failed",
      { detail: `code=${pick(f.code, SAFE_CODE)} response=${typeof f.responseCode === "number" && /^\d{3}$/.test(String(f.responseCode)) ? f.responseCode : "none"} command=${pick(command, /^[A-Z]{2,10}$/)}` },
      logDeps(deps),
    );
    line("failed", "guest");
    return { result: "failed", role: "guest" };
  }
  line("sent", "guest");
  return { result: "sent", role: "guest" };
}

/**
 * The role of a request by its three cookies: the owner session wins, then a guest session of an active guest, then a
 * demo session, else null. An absent or unknown guest cookie (or no `guests.db`) falls through to the demo lookup; a
 * guest-store or demo-store fault is null (fail closed). Faults log `session_check db error` for the owner store,
 * `guests_db=error op=session` and `demo_db=error op=session`.
 */
export function sessionRole(env: Env, tokens: { owner?: string; guest?: string; demo?: string }, deps: LoginDeps = {}): Role | null {
  const valid = (t: string | undefined): t is string => typeof t === "string" && t.length > 0 && t.length <= MAX_TOKEN_LENGTH;
  if (valid(tokens.owner) && hasSession(env, tokens.owner, deps)) return "owner";
  if (!readSessionConfig(env).ok) return null;
  const now = (deps.now ?? (() => new Date()))();
  if (valid(tokens.guest)) {
    try {
      const db = openGuests(env, deps);
      if (db !== null && findGuestSession(db, tokens.guest, now) !== null) return "guest";
    } catch (e) {
      guestsFailed(env, "session", e, deps);
      return null;
    }
  }
  if (!valid(tokens.demo)) return null;
  try {
    const db = openDemo(env, deps);
    return db !== null && demoSessionContact(db, tokens.demo, now) !== null ? "demo" : null;
  } catch (e) {
    demoFailed(env, "session", e, deps);
    return null;
  }
}

export function endGuestSession(env: Env, token: string, deps: LoginDeps = {}): void {
  if (!readSessionConfig(env).ok || typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return;
  try {
    const db = openGuests(env, deps);
    if (db !== null) deleteGuestSession(db, token);
  } catch (e) {
    guestsFailed(env, "logout", e, deps);
    // fail closed: the cookie is cleared by the caller either way
  }
}

export function endDemoSession(env: Env, token: string, deps: LoginDeps = {}): void {
  if (!readSessionConfig(env).ok || typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return;
  try {
    const db = openDemo(env, deps);
    if (db !== null) deleteDemoSession(db, token);
  } catch (e) {
    demoFailed(env, "logout", e, deps);
    // fail closed: the cookie is cleared by the caller either way
  }
}
