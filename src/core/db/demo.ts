import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { engineRoot } from "../status/engine-root";
import { openDatabase, type Db } from "./open";
import { LOGIN_TOKEN_TTL_MIN } from "./portal-auth";
import { readOnlyHandle, withReadPass } from "./read-only";

type Env = Record<string, string | undefined>;

/** The demo migration track, resolved from this module so a traced standalone copy finds it too. */
export const demoMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "demo-migrations");

/** Link mails issued: per contact and across all contacts, per 24 h. */
export const DEMO_LINK_LIMITS = { perContact24h: 3, global24h: 10 };
/** Sample digest mails (FR-032): per contact and across all contacts, per 24 h. */
export const DEMO_SAMPLE_LIMITS = { perContact24h: 1, global24h: 5 };
export const DEMO_SESSION_DAYS = 7;
export const DEMO_RETENTION_DAYS = 365;
export const DEMO_UNCONFIRMED_DAYS = 7;
const REQUEST_KEEP_DAYS = 2;

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const iso = (d: Date) => d.toISOString();
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

export type DemoRead<T> = { ok: true; value: T } | { ok: false; state: "none" | "busy" | "unavailable" };
export interface DemoContact {
  id: number;
  address: string;
  consentAt: string;
  firstEntryAt: string | null;
  lastEntryAt: string | null;
  entries: number;
}

/** `<engine root>/data/demo.db`, or null when no root is configured. */
export function demoDbPath(env: Env): string | null {
  const root = engineRoot(env);
  return root === null ? null : join(root, "data", "demo.db");
}

// One read-write handle per path per process (migrated on first open); only a writer creates the file.
const handles = new Map<string, Db>();

/** The writer's handle: creates and migrates `demo.db` on first use. */
export function openDemoWriter(env: Env): Db {
  const path = demoDbPath(env);
  if (path === null) throw new Error("no engine root configured");
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, demoMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

/** Drops this root's cached writer handle after a non-busy fault so the next request reopens it. */
export function dropDemoHandle(env: Env): void {
  const path = demoDbPath(env);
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
export function closeDemoDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** One read-only pass over an existing `demo.db`: absent is `none`, busy `busy`, any other fault `unavailable`. Never creates or migrates. */
export function withDemoRead<T>(env: Env, fn: (db: Db) => T): DemoRead<T> {
  const path = demoDbPath(env);
  if (path === null) return { ok: false, state: "unavailable" };
  if (!existsSync(path)) return { ok: false, state: "none" };
  const handle = readOnlyHandle(path, demoMigrationsDir, { env });
  if (!handle.ok) return { ok: false, state: handle.state };
  const pass = withReadPass(handle, fn, { head: "demo_db=error" });
  return pass.ok ? { ok: true, value: pass.value } : { ok: false, state: pass.state };
}

const n = (db: Db, sql: string, ...args: unknown[]) => (db.prepare(sql).get(...args) as { n: number }).n;

export type RequestLinkResult = { ok: true; contactId: number; token: string } | { ok: false; capped: "contact" | "global" };

/**
 * One login link for an address. A capped request writes nothing (no contact, request or token row); an allowed one
 * upserts the contact with the consent time, counts the request and stores a fifteen-minute token as a hash.
 */
export function requestLink(db: Db, address: string, now: Date): RequestLinkResult {
  return db
    .transaction((): RequestLinkResult => {
      const since = iso(plus(now, -DAY));
      const known = db.prepare("SELECT id FROM contacts WHERE address = ?").get(address) as { id: number } | undefined;
      const mine = known === undefined ? 0 : n(db, "SELECT COUNT(*) AS n FROM link_requests WHERE contact_id = ? AND at > ?", known.id, since);
      if (mine >= DEMO_LINK_LIMITS.perContact24h) return { ok: false, capped: "contact" };
      if (n(db, "SELECT COUNT(*) AS n FROM link_requests WHERE at > ?", since) >= DEMO_LINK_LIMITS.global24h) return { ok: false, capped: "global" };
      let contactId = known?.id;
      if (contactId === undefined) {
        contactId = Number(db.prepare("INSERT INTO contacts (address, consent_at, created_at) VALUES (?, ?, ?)").run(address, iso(now), iso(now)).lastInsertRowid);
      } else {
        db.prepare("UPDATE contacts SET consent_at = ? WHERE id = ?").run(iso(now), contactId);
      }
      db.prepare("INSERT INTO link_requests (at, contact_id) VALUES (?, ?)").run(iso(now), contactId);
      const token = newToken();
      db.prepare("INSERT INTO tokens (token_hash, contact_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
        hash(token),
        contactId,
        iso(now),
        iso(plus(now, LOGIN_TOKEN_TTL_MIN * MIN)),
      );
      return { ok: true, contactId, token };
    })
    .immediate();
}

/** Spends a token and opens a seven-day session in one transaction; `invalid` when unknown, used or expired. */
export function consumeToken(db: Db, token: string, now: Date): { contactId: number; sessionToken: string } | "invalid" {
  return db
    .transaction((): { contactId: number; sessionToken: string } | "invalid" => {
      const t = db.prepare("SELECT contact_id AS contactId FROM tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at >= ?").get(hash(token), iso(now)) as
        | { contactId: number }
        | undefined;
      if (!t) return "invalid";
      db.prepare("UPDATE tokens SET used_at = ? WHERE token_hash = ?").run(iso(now), hash(token));
      const sessionToken = newToken();
      db.prepare("INSERT INTO sessions (token_hash, contact_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
        hash(sessionToken),
        t.contactId,
        iso(now),
        iso(plus(now, DEMO_SESSION_DAYS * DAY)),
      );
      db.prepare("UPDATE contacts SET entries = entries + 1, last_entry_at = ?, first_entry_at = COALESCE(first_entry_at, ?) WHERE id = ?").run(iso(now), iso(now), t.contactId);
      return { contactId: t.contactId, sessionToken };
    })
    .immediate();
}

/** The contact of a live session, else null. */
export function sessionContact(db: Db, sessionToken: string, now: Date): { contactId: number; address: string } | null {
  const r = db
    .prepare("SELECT c.id AS contactId, c.address FROM sessions s JOIN contacts c ON c.id = s.contact_id WHERE s.token_hash = ? AND s.expires_at > ?")
    .get(hash(sessionToken), iso(now)) as { contactId: number; address: string } | undefined;
  return r ?? null;
}

export function endSession(db: Db, sessionToken: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hash(sessionToken));
}

/** Whether another sample digest may go to this contact (and, globally, to anyone) now. */
export function sampleAllowed(db: Db, contactId: number, now: Date): "ok" | "contact" | "global" {
  const since = iso(plus(now, -DAY));
  // A certain failure (`failed`) never consumed a slot: only `sent` and `uncertain` rows count.
  if (n(db, "SELECT COUNT(*) AS n FROM samples WHERE contact_id = ? AND at > ? AND result IN ('sent', 'uncertain')", contactId, since) >= DEMO_SAMPLE_LIMITS.perContact24h) return "contact";
  if (n(db, "SELECT COUNT(*) AS n FROM samples WHERE at > ? AND result IN ('sent', 'uncertain')", since) >= DEMO_SAMPLE_LIMITS.global24h) return "global";
  return "ok";
}

/**
 * Checks the limits and, in the same immediate transaction, writes the sample row as `uncertain` (it counts until the
 * send is settled), so two parallel clicks cannot both pass the check. `settleSample` then makes it `sent`, or `failed`
 * (a certain failure frees the slot).
 */
export function reserveSample(db: Db, contactId: number, edition: string, now: Date): { ok: true; rowid: number } | { ok: false; capped: "contact" | "global" } {
  return db
    .transaction((): { ok: true; rowid: number } | { ok: false; capped: "contact" | "global" } => {
      const allowed = sampleAllowed(db, contactId, now);
      if (allowed !== "ok") return { ok: false, capped: allowed };
      const r = db.prepare("INSERT INTO samples (at, contact_id, edition, result) VALUES (?, ?, ?, 'uncertain')").run(iso(now), contactId, edition);
      return { ok: true, rowid: Number(r.lastInsertRowid) };
    })
    .immediate();
}

export function settleSample(db: Db, rowid: number, result: "sent" | "failed" | "uncertain"): void {
  db.prepare("UPDATE samples SET result = ? WHERE rowid = ?").run(result, rowid);
}

export function recordSample(db: Db, contactId: number, edition: string | null, result: "sent" | "failed" | "uncertain", now: Date): void {
  db.prepare("INSERT INTO samples (at, contact_id, edition, result) VALUES (?, ?, ?, ?)").run(iso(now), contactId, edition, result);
}

/** Contacts that entered at least once, newest entry first. */
export function listContacts(db: Db): DemoContact[] {
  return (
    db
      .prepare(
        `SELECT id, address, consent_at AS consentAt, first_entry_at AS firstEntryAt, last_entry_at AS lastEntryAt, entries
         FROM contacts WHERE entries > 0 ORDER BY last_entry_at DESC, id DESC`,
      )
      .all() as DemoContact[]
  );
}

/** Contacts whose first entry is within the last seven days. */
export function countNew7d(db: Db, now: Date): number {
  return n(db, "SELECT COUNT(*) AS n FROM contacts WHERE first_entry_at > ?", iso(plus(now, -7 * DAY)));
}

export function counts(db: Db, now: Date): { contacts: number; new7d: number; sessions: number } {
  return {
    contacts: n(db, "SELECT COUNT(*) AS n FROM contacts WHERE entries > 0"),
    new7d: countNew7d(db, now),
    sessions: n(db, "SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?", iso(now)),
  };
}

/** Removes a contact; the cascade ends its sessions and tokens, while request and sample rows stay for the limits. */
export function removeContact(db: Db, address: string): "ok" | "not_found" {
  return db.prepare("DELETE FROM contacts WHERE address = ?").run(address).changes > 0 ? "ok" : "not_found";
}

/** Retention: old contacts, never-entered ones, spent tokens, expired sessions, old request and sample rows. */
export function prune(db: Db, now: Date): { deleted: number; contacts: number } {
  return db
    .transaction(() => {
      const kept = iso(plus(now, -DEMO_RETENTION_DAYS * DAY));
      const unconfirmed = iso(plus(now, -DEMO_UNCONFIRMED_DAYS * DAY));
      const a = db.prepare("DELETE FROM contacts WHERE COALESCE(last_entry_at, created_at) < ?").run(kept).changes;
      const b = db.prepare("DELETE FROM contacts WHERE entries = 0 AND created_at < ?").run(unconfirmed).changes;
      db.prepare("DELETE FROM tokens WHERE used_at IS NOT NULL OR expires_at < ?").run(iso(now));
      db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(iso(now));
      const old = iso(plus(now, -REQUEST_KEEP_DAYS * DAY));
      db.prepare("DELETE FROM link_requests WHERE at <= ?").run(old);
      db.prepare("DELETE FROM samples WHERE at <= ?").run(old);
      return { deleted: a + b, contacts: n(db, "SELECT COUNT(*) AS n FROM contacts") };
    })
    .immediate();
}
