import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { engineRoot } from "../status/engine-root";
import { openDatabase, type Db } from "./open";
import { LOGIN_TOKEN_TTL_MIN } from "./portal-auth";
import { readOnlyHandle, withReadPass } from "./read-only";

type Env = Record<string, string | undefined>;

/** The guests migration track, resolved from this module so a traced standalone copy finds it too. */
export const guestsMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "guests-migrations");

export const GUEST_CAP = 10;
export const INVITE_TTL_DAYS = 7;
export const GUEST_SESSION_DAYS = 30;
/** Mails issued: per guest per window, and across all guests per 24 h. */
export const GUEST_LINK_LIMITS = { per15min: 3, per24h: 10, global24h: 30 };
const LOGIN_LOG_KEEP = 20;

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const iso = (d: Date) => d.toISOString();
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

export type GuestState = "invited" | "active" | "disabled";
export type GuestStatus = GuestState | "expired";

export interface GuestRow {
  id: number;
  address: string;
  state: GuestState;
  status: GuestStatus;
  invitedAt: string | null;
  inviteExpiresAt: string | null;
  activatedAt: string | null;
  lastLoginAt: string | null;
  disabledAt: string | null;
  /** ISO times of the newest logins, newest first (at most 20). */
  logins: string[];
}

export type GuestRead<T> = { ok: true; value: T } | { ok: false; state: "none" | "busy" | "unavailable" };

/** `<engine root>/data/guests.db`, or null when no root is configured. */
export function guestsDbPath(env: Env): string | null {
  const root = engineRoot(env);
  return root === null ? null : join(root, "data", "guests.db");
}

// One read-write handle per path per process (migrated on first open); only a writer creates the file.
const handles = new Map<string, Db>();

/** The writer's handle: creates and migrates `guests.db` on first use. */
export function openGuestsWriter(env: Env): Db {
  const path = guestsDbPath(env);
  if (path === null) throw new Error("no engine root configured");
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, guestsMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

/** True while the writer handle of this root is cached (tests observe the drop after a fault). */
export function hasGuestsHandle(env: Env): boolean {
  const path = guestsDbPath(env);
  return path !== null && handles.has(path);
}

/** Drops this root's cached writer handle after a non-busy fault so the next request reopens it; never touches another store. */
export function dropGuestsHandle(env: Env): void {
  const path = guestsDbPath(env);
  const db = path === null ? undefined : handles.get(path);
  if (path === null || db === undefined) return;
  handles.delete(path);
  try {
    db.close();
  } catch {
    // a handle that cannot close is dropped all the same
  }
}

/** Closes every cached handle (tests, shutdown). */
export function closeGuestsDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** One read-only pass over an existing `guests.db`: absent is `none`, busy `busy`, any other fault `unavailable`. Never creates or migrates. */
export function withGuestsRead<T>(env: Env, fn: (db: Db) => T): GuestRead<T> {
  const path = guestsDbPath(env);
  if (path === null) return { ok: false, state: "unavailable" };
  if (!existsSync(path)) return { ok: false, state: "none" };
  const handle = readOnlyHandle(path, guestsMigrationsDir, { env });
  if (!handle.ok) return { ok: false, state: handle.state };
  const pass = withReadPass(handle, fn, { head: "guests_db=error" });
  return pass.ok ? { ok: true, value: pass.value } : { ok: false, state: pass.state };
}

interface Row {
  id: number;
  address: string;
  state: GuestState;
  invited_at: string | null;
  invite_expires_at: string | null;
  activated_at: string | null;
  last_login_at: string | null;
  disabled_at: string | null;
}

function statusOf(r: Row, now: Date): GuestStatus {
  if (r.state === "invited" && r.invite_expires_at !== null && iso(now) > r.invite_expires_at) return "expired";
  return r.state;
}

/** Every guest with its derived status and last logins, oldest invitation first. */
export function listGuests(db: Db, now: Date): GuestRow[] {
  const rows = db.prepare("SELECT * FROM guests ORDER BY id").all() as Row[];
  const logins = db.prepare("SELECT at FROM guest_logins WHERE guest_id = ? ORDER BY at DESC, id DESC LIMIT ?");
  return rows.map((r) => ({
    id: r.id,
    address: r.address,
    state: r.state,
    status: statusOf(r, now),
    invitedAt: r.invited_at,
    inviteExpiresAt: r.invite_expires_at,
    activatedAt: r.activated_at,
    lastLoginAt: r.last_login_at,
    disabledAt: r.disabled_at,
    logins: (logins.all(r.id, LOGIN_LOG_KEEP) as { at: string }[]).map((l) => l.at),
  }));
}

export function findGuestByAddress(db: Db, address: string): { id: number; address: string; state: GuestState; status: GuestStatus } | null {
  const r = db.prepare("SELECT * FROM guests WHERE address = ?").get(address) as Row | undefined;
  return r ? { id: r.id, address: r.address, state: r.state, status: statusOf(r, new Date()) } : null;
}

function writeInvite(db: Db, guestId: number, now: Date): { token: string; inviteExpiresAt: string } {
  const token = newToken();
  const expires = iso(plus(now, INVITE_TTL_DAYS * DAY));
  db.prepare("UPDATE guest_tokens SET used_at = ? WHERE guest_id = ? AND used_at IS NULL").run(iso(now), guestId);
  db.prepare("INSERT INTO guest_tokens (token_hash, guest_id, kind, created_at, expires_at) VALUES (?, ?, 'invite', ?, ?)").run(
    hash(token),
    guestId,
    iso(now),
    expires,
  );
  db.prepare("UPDATE guests SET invited_at = ?, invite_expires_at = ? WHERE id = ?").run(iso(now), expires, guestId);
  return { token, inviteExpiresAt: expires };
}

export type InsertResult = { kind: "ok"; id: number; token: string; inviteExpiresAt: string } | { kind: "exists" | "cap" };

/** Adds an invited guest with a seven-day invite token; refuses a known address and the eleventh row of any state. */
export function insertGuest(db: Db, address: string, now: Date): InsertResult {
  return db
    .transaction((): InsertResult => {
      if (db.prepare("SELECT 1 FROM guests WHERE address = ?").get(address) !== undefined) return { kind: "exists" };
      if ((db.prepare("SELECT COUNT(*) AS n FROM guests").get() as { n: number }).n >= GUEST_CAP) return { kind: "cap" };
      const id = Number(db.prepare("INSERT INTO guests (address, state) VALUES (?, 'invited')").run(address).lastInsertRowid);
      return { kind: "ok", id, ...writeInvite(db, id, now) };
    })
    .immediate();
}

/** A new invite token and expiry; the guest's older unused tokens are voided. */
export function replaceInvite(db: Db, guestId: number, now: Date): { token: string; inviteExpiresAt: string } {
  return db.transaction(() => writeInvite(db, guestId, now)).immediate();
}

/** Disables a guest at once: sessions deleted, unused tokens voided. */
export function setDisabled(db: Db, guestId: number, now: Date): void {
  db.transaction(() => {
    db.prepare("UPDATE guests SET state = 'disabled', disabled_at = ? WHERE id = ?").run(iso(now), guestId);
    db.prepare("DELETE FROM guest_sessions WHERE guest_id = ?").run(guestId);
    db.prepare("UPDATE guest_tokens SET used_at = ? WHERE guest_id = ? AND used_at IS NULL").run(iso(now), guestId);
  }).immediate();
}

/** Back to `active` when the guest had signed in, else to `invited` with a fresh expiry. */
export function setEnabled(db: Db, guestId: number, now: Date): void {
  db.prepare(
    `UPDATE guests SET disabled_at = NULL,
       state = CASE WHEN activated_at IS NOT NULL THEN 'active' ELSE 'invited' END,
       invite_expires_at = CASE WHEN activated_at IS NOT NULL THEN invite_expires_at ELSE ? END
     WHERE id = ? AND state = 'disabled'`,
  ).run(iso(plus(now, INVITE_TTL_DAYS * DAY)), guestId);
}

/** Removes a guest; the foreign keys cascade every dependent row. */
export function deleteGuest(db: Db, guestId: number): void {
  db.prepare("DELETE FROM guests WHERE id = ?").run(guestId);
}

/** Whether another login mail may be issued to this guest (and, globally, to any guest) now. */
export function guestLinkAllowed(db: Db, guestId: number, now: Date): boolean {
  const n = (sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;
  const mine = "SELECT COUNT(*) AS n FROM guest_link_requests WHERE guest_id = ? AND at > ?";
  return (
    n(mine, guestId, iso(plus(now, -15 * MIN))) < GUEST_LINK_LIMITS.per15min &&
    n(mine, guestId, iso(plus(now, -DAY))) < GUEST_LINK_LIMITS.per24h &&
    n("SELECT COUNT(*) AS n FROM guest_link_requests WHERE at > ?", iso(plus(now, -DAY))) < GUEST_LINK_LIMITS.global24h
  );
}

/** Counts one issued mail; call only after a token was issued. */
export function recordGuestLinkRequest(db: Db, guestId: number, now: Date): void {
  db.prepare("INSERT INTO guest_link_requests (guest_id, at) VALUES (?, ?)").run(guestId, iso(now));
}

/** A fifteen-minute login token; voids only this guest's unused tokens. */
export function issueGuestLoginToken(db: Db, guestId: number, now: Date): string {
  const token = newToken();
  db.transaction(() => {
    db.prepare("UPDATE guest_tokens SET used_at = ? WHERE guest_id = ? AND used_at IS NULL").run(iso(now), guestId);
    db.prepare("INSERT INTO guest_tokens (token_hash, guest_id, kind, created_at, expires_at) VALUES (?, ?, 'login', ?, ?)").run(
      hash(token),
      guestId,
      iso(now),
      iso(plus(now, LOGIN_TOKEN_TTL_MIN * MIN)),
    );
  }).immediate();
  return token;
}

/** Spends a token and opens a session in one transaction; null when unknown, used, expired, or the guest is disabled or past its invitation. */
export function consumeGuestToken(db: Db, token: string, now: Date): { guestId: number; session: string } | null {
  return db
    .transaction((): { guestId: number; session: string } | null => {
      const t = db
        .prepare(
          `SELECT t.guest_id AS guestId, g.state, g.invite_expires_at AS inviteExpiresAt FROM guest_tokens t
           JOIN guests g ON g.id = t.guest_id
           WHERE t.token_hash = ? AND t.used_at IS NULL AND t.expires_at >= ?`,
        )
        .get(hash(token), iso(now)) as { guestId: number; state: GuestState; inviteExpiresAt: string | null } | undefined;
      if (!t || t.state === "disabled") return null;
      if (t.state === "invited" && t.inviteExpiresAt !== null && iso(now) > t.inviteExpiresAt) return null;
      db.prepare("UPDATE guest_tokens SET used_at = ? WHERE token_hash = ?").run(iso(now), hash(token));
      db.prepare("UPDATE guests SET state = 'active', activated_at = COALESCE(activated_at, ?), last_login_at = ? WHERE id = ?").run(iso(now), iso(now), t.guestId);
      const session = newToken();
      db.prepare("INSERT INTO guest_sessions (token_hash, guest_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
        hash(session),
        t.guestId,
        iso(now),
        iso(plus(now, GUEST_SESSION_DAYS * DAY)),
      );
      db.prepare("INSERT INTO guest_logins (guest_id, at) VALUES (?, ?)").run(t.guestId, iso(now));
      db.prepare(
        "DELETE FROM guest_logins WHERE guest_id = ? AND id NOT IN (SELECT id FROM guest_logins WHERE guest_id = ? ORDER BY at DESC, id DESC LIMIT ?)",
      ).run(t.guestId, t.guestId, LOGIN_LOG_KEEP);
      return { guestId: t.guestId, session };
    })
    .immediate();
}

/** The guest id of a live session of an active guest, else null. */
export function findGuestSession(db: Db, token: string, now: Date): number | null {
  const r = db
    .prepare(
      "SELECT s.guest_id AS id FROM guest_sessions s JOIN guests g ON g.id = s.guest_id WHERE s.token_hash = ? AND s.expires_at > ? AND g.state = 'active'",
    )
    .get(hash(token), iso(now)) as { id: number } | undefined;
  return r?.id ?? null;
}

export function deleteGuestSession(db: Db, token: string): void {
  db.prepare("DELETE FROM guest_sessions WHERE token_hash = ?").run(hash(token));
}

/** Drops expired tokens and sessions and link requests older than 24 hours. */
export function pruneGuests(db: Db, now: Date): void {
  db.transaction(() => {
    db.prepare("DELETE FROM guest_tokens WHERE expires_at < ?").run(iso(now));
    db.prepare("DELETE FROM guest_sessions WHERE expires_at <= ?").run(iso(now));
    db.prepare("DELETE FROM guest_link_requests WHERE at <= ?").run(iso(plus(now, -DAY)));
  }).immediate();
}
