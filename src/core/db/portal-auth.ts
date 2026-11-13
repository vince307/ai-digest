import { createHash, randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { openDatabase, probeDatabase, type Db, type ProbeDeps } from "./open";

export const LOGIN_TOKEN_TTL_MIN = 15;
export const SESSION_DAYS = 30;
export const LINK_LIMITS = { per15min: 3, per24h: 10 };

const MIN = 60_000;
const DAY = 24 * 60 * MIN;

/** The portal migration track, resolved from this module so a traced standalone copy finds it too. */
export const portalMigrationsDir = join(dirname(fileURLToPath(import.meta.url)), "portal-migrations");

type Env = Record<string, string | undefined>;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const iso = (d: Date) => d.toISOString();
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);

/** `<AI_DIGEST_ROOT>/data/portal/portal.db`, or null when the root is unset or blank. */
export function portalDbPath(env: Env): string | null {
  const root = env.AI_DIGEST_ROOT?.trim();
  return root ? join(root, "data", "portal", "portal.db") : null;
}

/** Opens the portal database; refuses during `next build` (nothing may touch the file then). */
export function openPortalDb(env: Env): Db {
  if (env.NEXT_PHASE === "phase-production-build") throw new Error("portal db is not opened during the build");
  const path = portalDbPath(env);
  if (!path) throw new Error("AI_DIGEST_ROOT is unset or blank");
  return openDatabase(path, portalMigrationsDir);
}

/** Side-effect-free readiness probe of the portal database (see `probeDatabase`); refuses during `next build`. */
export function probePortalDb(env: Env, deps: ProbeDeps = {}): { version: number; target: number } {
  if (env.NEXT_PHASE === "phase-production-build") throw new Error("portal db is not opened during the build");
  const path = portalDbPath(env);
  if (!path) throw new Error("AI_DIGEST_ROOT is unset or blank");
  return probeDatabase(path, portalMigrationsDir, deps);
}

/** Counts earlier requests in both windows and records this one, in one transaction. */
export function recordLinkRequest(db: Db, now: Date, limits = LINK_LIMITS): "ok" | "throttled" {
  return db.transaction((): "ok" | "throttled" => {
    const count = (since: Date) =>
      (db.prepare("SELECT count(*) AS n FROM login_requests WHERE at > ?").get(iso(since)) as { n: number }).n;
    if (count(plus(now, -15 * MIN)) >= limits.per15min || count(plus(now, -DAY)) >= limits.per24h) {
      return "throttled";
    }
    db.prepare("INSERT INTO login_requests (at) VALUES (?)").run(iso(now));
    return "ok";
  }).immediate();
}

/** New one-time token (stored hashed); older unused tokens are invalidated. */
export function issueLoginToken(db: Db, now: Date): string {
  const token = randomBytes(32).toString("base64url");
  db.transaction(() => {
    db.prepare("UPDATE login_tokens SET used_at = ? WHERE used_at IS NULL").run(iso(now));
    db.prepare("INSERT INTO login_tokens (token_hash, created_at, expires_at) VALUES (?, ?, ?)").run(
      hash(token),
      iso(now),
      iso(plus(now, LOGIN_TOKEN_TTL_MIN * MIN)),
    );
  }).immediate();
  return token;
}

/** Atomically spends a login token and creates a session; null when unknown, used or expired. */
export function consumeLoginToken(db: Db, token: string, now: Date): string | null {
  return db.transaction((): string | null => {
    const res = db
      .prepare("UPDATE login_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?")
      .run(iso(now), hash(token), iso(now));
    if (res.changes !== 1) return null;
    const session = randomBytes(32).toString("base64url");
    db.prepare("INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)").run(
      hash(session),
      iso(now),
      iso(plus(now, SESSION_DAYS * DAY)),
    );
    return session;
  }).immediate();
}

export function findSession(db: Db, token: string, now: Date): boolean {
  return db.prepare("SELECT 1 FROM sessions WHERE token_hash = ? AND expires_at > ?").get(hash(token), iso(now)) !== undefined;
}

export function deleteSession(db: Db, token: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hash(token));
}

export function pruneExpired(db: Db, now: Date): void {
  db.transaction(() => {
    db.prepare("DELETE FROM login_tokens WHERE expires_at <= ?").run(iso(now));
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(iso(now));
    db.prepare("DELETE FROM login_requests WHERE at <= ?").run(iso(plus(now, -DAY)));
  }).immediate();
}
