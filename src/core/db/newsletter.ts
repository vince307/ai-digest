import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { engineRoot } from "../status/engine-root";
import { openDatabase, type Db } from "./open";
import { readOnlyHandle, withReadPass } from "./read-only";

type Env = Record<string, string | undefined>;

/** The newsletter migration track, resolved from this module so a traced standalone copy finds it too. */
export const newsletterMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "newsletter-migrations");

export const CONFIRM_TTL_DAYS = 7;
/** Confirmation mails: per address and across all addresses per 24 h. */
export const SIGNUP_LIMITS = { perAddress24h: 1, global24h: 20 };
/** Pending (unexpired) rows that stop new sign-ups for everyone. */
export const PENDING_CAP = 50;
/** Confirmed rows that stop new confirmations. */
export const SUBSCRIBER_CAP = 50;
/** The date of the privacy sentence the form shows; changes with it. */
export const NEWSLETTER_CONSENT_VERSION = "2026-11-29";

const DAY = 24 * 60 * 60_000;
const iso = (d: Date) => d.toISOString();
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

export type NewsletterRead<T> = { ok: true; value: T } | { ok: false; state: "none" | "busy" | "unavailable"; code?: string };

/** `<engine root>/data/newsletter.db`, or null when no root is configured. */
export function newsletterDbPath(env: Env): string | null {
  const root = engineRoot(env);
  return root === null ? null : join(root, "data", "newsletter.db");
}

// One read-write handle per path per process (migrated on first open); only a writer creates the file.
const handles = new Map<string, Db>();

/** The writer's handle: creates and migrates `newsletter.db` on first use. */
export function openNewsletterWriter(env: Env): Db {
  const path = newsletterDbPath(env);
  if (path === null) throw new Error("no engine root configured");
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, newsletterMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

/** Closes every cached handle (tests, shutdown). */
export function closeNewsletterDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** One read-only pass over an existing `newsletter.db`: absent is `none`, busy `busy`, any other fault `unavailable`. Never creates or migrates. */
export function withNewsletterRead<T>(env: Env, fn: (db: Db) => T): NewsletterRead<T> {
  const path = newsletterDbPath(env);
  if (path === null) return { ok: false, state: "unavailable" };
  if (!existsSync(path)) return { ok: false, state: "none" };
  const handle = readOnlyHandle(path, newsletterMigrationsDir, { env });
  if (!handle.ok) return { ok: false, state: handle.state, code: handle.code };
  const pass = withReadPass(handle, fn, { head: "newsletter_db=error" });
  return pass.ok ? { ok: true, value: pass.value } : { ok: false, state: pass.state, code: pass.code };
}

export type SignupResult =
  | { kind: "capped" }
  | { kind: "full_pending" }
  | { kind: "quiet" }
  | { kind: "mail"; confirmToken: string; unsubscribeToken: string };
export type ConfirmResult = "ok" | "expired" | "unknown" | "full";

/**
 * One sign-up in one immediate transaction. Order: prune, then the two address-independent caps (global mails per 24 h,
 * pending rows), and only then the address lookup, so the answer for a capped request never depends on the address.
 */
export function recordSignup(db: Db, address: string, now: Date): SignupResult {
  return db
    .transaction((): SignupResult => {
      pruneRows(db, now);
      const nowIso = iso(now);
      const mails = (db.prepare("SELECT COUNT(*) AS n FROM signup_mails WHERE sent_at > ?").get(iso(plus(now, -DAY))) as { n: number }).n;
      if (mails >= SIGNUP_LIMITS.global24h) return { kind: "capped" };
      const pending = (db.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE state = 'pending' AND confirm_expires_at > ?").get(nowIso) as { n: number }).n;
      if (pending >= PENDING_CAP) return { kind: "full_pending" };
      const row = db.prepare("SELECT id, state, last_mail_at, unsubscribe_token FROM subscribers WHERE address = ?").get(address) as
        | { id: number; state: string; last_mail_at: string | null; unsubscribe_token: string }
        | undefined;
      const confirmToken = newToken();
      const expires = iso(plus(now, CONFIRM_TTL_DAYS * DAY));
      let id: number;
      let unsubscribeToken: string;
      if (row === undefined) {
        unsubscribeToken = newToken();
        id = Number(
          db
            .prepare(
              "INSERT INTO subscribers (address, state, consent_version, created_at, confirm_hash, confirm_expires_at, unsubscribe_token, last_mail_at) VALUES (?, 'pending', ?, ?, ?, ?, ?, ?)",
            )
            .run(address, NEWSLETTER_CONSENT_VERSION, nowIso, hash(confirmToken), expires, unsubscribeToken, nowIso).lastInsertRowid,
        );
      } else {
        if (row.state !== "pending") return { kind: "quiet" };
        if (row.last_mail_at !== null && row.last_mail_at > iso(plus(now, -DAY * SIGNUP_LIMITS.perAddress24h))) return { kind: "quiet" };
        id = row.id;
        unsubscribeToken = row.unsubscribe_token;
        db.prepare("UPDATE subscribers SET confirm_hash = ?, confirm_expires_at = ?, last_mail_at = ? WHERE id = ?").run(hash(confirmToken), expires, nowIso, id);
      }
      db.prepare("INSERT INTO signup_mails (subscriber_id, sent_at) VALUES (?, ?)").run(id, nowIso);
      return { kind: "mail", confirmToken, unsubscribeToken };
    })
    .immediate();
}

/**
 * Confirms by the token's hash. A used token answers `ok` again and changes nothing; a pending one needs an unexpired
 * hash and room under `SUBSCRIBER_CAP`, decided in the same transaction as the update.
 */
export function confirm(db: Db, token: string, now: Date): ConfirmResult {
  if (token === "") return "unknown";
  return db
    .transaction((): ConfirmResult => {
      const row = db.prepare("SELECT state FROM subscribers WHERE confirm_hash = ?").get(hash(token)) as { state: string } | undefined;
      if (row === undefined) return "unknown";
      if (row.state === "confirmed") return "ok";
      const confirmedCount = (db.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE state = 'confirmed'").get() as { n: number }).n;
      const done = db
        .prepare(
          "UPDATE subscribers SET state = 'confirmed', confirmed_at = ? WHERE confirm_hash = ? AND state = 'pending' AND confirm_expires_at > ? AND ? < ?",
        )
        .run(iso(now), hash(token), iso(now), confirmedCount, SUBSCRIBER_CAP);
      if (done.changes > 0) return "ok";
      return confirmedCount >= SUBSCRIBER_CAP ? "full" : "expired";
    })
    .immediate();
}

/** Deletes the row holding this unsubscribe token (pending or confirmed). */
export function unsubscribe(db: Db, token: string): "ok" | "unknown" {
  if (token === "") return "unknown";
  return db.prepare("DELETE FROM subscribers WHERE unsubscribe_token = ?").run(token).changes > 0 ? "ok" : "unknown";
}

export function removeByAddress(db: Db, address: string): "ok" | "not_found" {
  return db.prepare("DELETE FROM subscribers WHERE address = ?").run(address).changes > 0 ? "ok" : "not_found";
}

/** Confirmed rows and unexpired pending rows. */
export function counts(db: Db, now: Date): { confirmed: number; pending: number } {
  const c = db.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE state = 'confirmed'").get() as { n: number };
  const p = db.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE state = 'pending' AND confirm_expires_at > ?").get(iso(now)) as { n: number };
  return { confirmed: c.n, pending: p.n };
}

function pruneRows(db: Db, now: Date): number {
  const gone = db.prepare("DELETE FROM subscribers WHERE state = 'pending' AND confirm_expires_at <= ?").run(iso(now)).changes;
  db.prepare("DELETE FROM signup_mails WHERE sent_at <= ?").run(iso(plus(now, -DAY)));
  return gone;
}

/** Drops expired pending rows and signup_mails older than 24 h; `deleted` counts subscriber rows. */
export function prune(db: Db, now: Date): { deleted: number } {
  return { deleted: db.transaction(() => pruneRows(db, now)).immediate() };
}

/** Confirmed subscribers for a list send, oldest confirmation first, at most `SUBSCRIBER_CAP`. */
export function confirmedSubscribers(db: Db): { address: string; unsubscribeToken: string }[] {
  return (
    db
      .prepare("SELECT address, unsubscribe_token AS unsubscribeToken FROM subscribers WHERE state = 'confirmed' ORDER BY confirmed_at, id LIMIT ?")
      .all(SUBSCRIBER_CAP) as { address: string; unsubscribeToken: string }[]
  );
}

/** Confirmed subscribers whose confirmation is at or before `atIso` (an ISO timestamp): the list an edition sent at that moment could reach. */
export function confirmedCountAtOrBefore(db: Db, atIso: string): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE state = 'confirmed' AND confirmed_at <= ?").get(atIso) as { n: number }).n;
}

/** Unsubscribe tokens of the confirmed subscribers confirmed at or before `atIso`: the same predicate as `confirmedCountAtOrBefore`. */
export function confirmedTokensAtOrBefore(db: Db, atIso: string): string[] {
  const rows = db.prepare("SELECT unsubscribe_token AS t FROM subscribers WHERE state = 'confirmed' AND confirmed_at <= ?").all(atIso) as { t: string }[];
  return rows.map((r) => r.t);
}

/** Whether this unsubscribe token still belongs to a confirmed row (re-checked before each list mail). */
export function isConfirmed(db: Db, unsubscribeToken: string): boolean {
  return db.prepare("SELECT 1 FROM subscribers WHERE unsubscribe_token = ? AND state = 'confirmed'").get(unsubscribeToken) !== undefined;
}
