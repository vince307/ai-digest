import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { openDatabase, type Db } from "./open";
import { readOnlyHandle, withReadPass } from "./read-only";

export const newsletterSendsMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "newsletter-sends-migrations");

export function newsletterSendsDbPath(root: string): string {
  return join(root, "data", "newsletter-sends.db");
}

const handles = new Map<string, Db>();

export function openNewsletterSendsWriter(root: string): Db {
  const path = newsletterSendsDbPath(root);
  let db = handles.get(path);
  if (!db) {
    db = openDatabase(path, newsletterSendsMigrationsDir);
    handles.set(path, db);
  }
  return db;
}

export function closeNewsletterSendsDbs(): void {
  for (const db of handles.values()) db.close();
  handles.clear();
}

/** The delivery record names a subscriber by this hash, never by address or raw token. */
export function subscriberKey(unsubscribeToken: string): string {
  return createHash("sha256").update(unsubscribeToken).digest("hex");
}

/** Rows older than this are deleted by `prune`. */
const RETAIN_MS = 35 * 86_400_000;

export interface DeliveryStore {
  /** `begun` for a new pair, else the existing row's state; anything that is not `sent` or `rejected` answers `started` (the safe side). */
  begin(edition: string, key: string, now: Date): "begun" | "sent" | "rejected" | "started";
  markSent(edition: string, key: string, now: Date): void;
  markRejected(edition: string, key: string, smtp: number | null, now: Date): void;
  forget(edition: string, key: string): void;
  prune(now: Date): number;
  /** How many of these keys have their newest `n` rows (by edition label, descending) all `rejected`; fewer than `n` rows is not dead. */
  deadCount(keys: string[], n: number): number;
}

/** The delivery reads and writes over one writer handle. */
export function createDeliveryStore(db: Db): DeliveryStore {
  const iso = (d: Date) => d.toISOString();
  return {
    begin(edition, key, now) {
      const r = db
        .prepare("INSERT INTO deliveries (edition, subscriber_key, state, started_at) VALUES (?, ?, 'started', ?) ON CONFLICT DO NOTHING")
        .run(edition, key, iso(now));
      if (r.changes > 0) return "begun";
      const row = db.prepare("SELECT state FROM deliveries WHERE edition = ? AND subscriber_key = ?").get(edition, key) as { state: string } | undefined;
      return row?.state === "sent" || row?.state === "rejected" ? row.state : "started";
    },
    markSent(edition, key, now) {
      db.prepare("UPDATE deliveries SET state = 'sent', ended_at = ? WHERE edition = ? AND subscriber_key = ?").run(iso(now), edition, key);
    },
    markRejected(edition, key, smtp, now) {
      db.prepare("UPDATE deliveries SET state = 'rejected', ended_at = ?, smtp = ? WHERE edition = ? AND subscriber_key = ?").run(iso(now), smtp, edition, key);
    },
    forget(edition, key) {
      db.prepare("DELETE FROM deliveries WHERE edition = ? AND subscriber_key = ? AND state = 'started'").run(edition, key);
    },
    deadCount(keys, n) {
      const newest = db.prepare("SELECT state FROM deliveries WHERE subscriber_key = ? ORDER BY edition DESC LIMIT ?");
      let dead = 0;
      for (const key of keys) {
        const rows = newest.all(key, n) as { state: string }[];
        if (rows.length === n && rows.every((r) => r.state === "rejected")) dead++;
      }
      return dead;
    },
    prune(now) {
      return db.prepare("DELETE FROM deliveries WHERE started_at < ?").run(iso(new Date(now.getTime() - RETAIN_MS))).changes;
    },
  };
}

export type NewsletterSendsRead<T> = { ok: true; value: T } | { ok: false; state: "none" | "busy" | "unavailable"; code?: string };

/** One read-only pass over an existing `newsletter-sends.db`: absent is `none`, busy `busy`, any other fault `unavailable`. Never creates or migrates. */
export function withNewsletterSendsRead<T>(root: string, fn: (db: Db) => T): NewsletterSendsRead<T> {
  const path = newsletterSendsDbPath(root);
  if (!existsSync(path)) return { ok: false, state: "none" };
  const handle = readOnlyHandle(path, newsletterSendsMigrationsDir);
  if (!handle.ok) return { ok: false, state: handle.state, code: handle.code };
  const pass = withReadPass(handle, fn, { head: "newsletter_sends_db=error" });
  return pass.ok ? { ok: true, value: pass.value } : { ok: false, state: pass.state, code: pass.code };
}

/** The state of every delivery row of one edition, keyed by `subscriber_key`. */
export function deliveryStates(db: Db, edition: string): Map<string, "started" | "sent" | "rejected"> {
  const rows = db.prepare("SELECT subscriber_key AS k, state AS s FROM deliveries WHERE edition = ?").all(edition) as { k: string; s: string }[];
  return new Map(rows.map((r) => [r.k, r.s === "sent" || r.s === "rejected" ? r.s : "started"]));
}

/** Rows of one edition in `deliveries`. */
export function deliveryRowCount(db: Db, edition: string): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM deliveries WHERE edition = ?").get(edition) as { n: number }).n;
}
