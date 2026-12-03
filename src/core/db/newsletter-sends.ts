import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openDatabase, type Db } from "./open";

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
  begin(edition: string, key: string, now: Date): "begun" | "exists";
  markSent(edition: string, key: string, now: Date): void;
  markRejected(edition: string, key: string, smtp: number | null, now: Date): void;
  forget(edition: string, key: string): void;
  prune(now: Date): number;
}

/** The delivery reads and writes over one writer handle. */
export function createDeliveryStore(db: Db): DeliveryStore {
  const iso = (d: Date) => d.toISOString();
  return {
    begin(edition, key, now) {
      const r = db
        .prepare("INSERT INTO deliveries (edition, subscriber_key, state, started_at) VALUES (?, ?, 'started', ?) ON CONFLICT DO NOTHING")
        .run(edition, key, iso(now));
      return r.changes > 0 ? "begun" : "exists";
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
    prune(now) {
      return db.prepare("DELETE FROM deliveries WHERE started_at < ?").run(iso(new Date(now.getTime() - RETAIN_MS))).changes;
    },
  };
}
