import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LINK_LIMITS,
  consumeLoginToken,
  deleteSession,
  findSession,
  issueLoginToken,
  openPortalDb,
  portalDbPath,
  portalMigrationsDir,
  pruneExpired,
  recordLinkRequest,
} from "./portal-auth";
import { migrate, migrationCount, openDatabase, type Db } from "./open";

let root: string;
let db: Db;
const T0 = new Date("2026-11-13T10:00:00Z");
const plus = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);
const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portal-auth-"));
  db = openPortalDb({ AI_DIGEST_ROOT: root });
});
afterEach(() => {
  db.close();
  rmSync(root, { recursive: true, force: true });
});

describe("portal db file and track", () => {
  it("lives under data/portal and reaches user_version 1, idempotently", () => {
    expect(portalDbPath({ AI_DIGEST_ROOT: root })).toBe(join(root, "data", "portal", "portal.db"));
    expect(db.pragma("user_version", { simple: true })).toBe(1);
    expect(migrate(db, portalMigrationsDir)).toBe(0);
    expect(db.pragma("journal_mode", { simple: true })).toBe("wal");
    expect(db.pragma("busy_timeout", { simple: true })).toBe(5000);
  });

  it("portalDbPath is null when the root is unset or blank", () => {
    expect(portalDbPath({})).toBeNull();
    expect(portalDbPath({ AI_DIGEST_ROOT: "  " })).toBeNull();
  });

  it("openPortalDb throws during the production build and without a root", () => {
    expect(() => openPortalDb({ AI_DIGEST_ROOT: root, NEXT_PHASE: "phase-production-build" })).toThrow();
    expect(() => openPortalDb({})).toThrow();
    expect(() => openPortalDb({ AI_DIGEST_ROOT: " " })).toThrow();
  });

  it("leaves an engine ai-digest.db byte-identical and at v8", () => {
    db.close();
    const enginePath = join(root, "data", "ai-digest.db");
    mkdirSync(join(root, "data"), { recursive: true });
    const eng = openDatabase(enginePath);
    eng.exec("CREATE TABLE IF NOT EXISTS marker (x)");
    eng.pragma("wal_checkpoint(TRUNCATE)");
    eng.close();
    const before = sha(enginePath);
    db = openPortalDb({ AI_DIGEST_ROOT: root });
    issueLoginToken(db, T0);
    expect(sha(enginePath)).toBe(before);
    expect(readdirSync(join(root, "data"))).not.toContain("ai-digest.db-wal");
    const check = openDatabase(enginePath);
    expect(check.pragma("user_version", { simple: true })).toBe(migrationCount());
    const tables = check.prepare("SELECT name FROM sqlite_master WHERE name = 'login_tokens'").all();
    expect(tables).toEqual([]);
    check.close();
  });
});

describe("login tokens", () => {
  it("consumes once, then refuses", () => {
    const t = issueLoginToken(db, T0);
    const s = consumeLoginToken(db, t, plus(T0, 1));
    expect(typeof s).toBe("string");
    expect(findSession(db, s!, plus(T0, 2))).toBe(true);
    expect(consumeLoginToken(db, t, plus(T0, 2))).toBeNull();
  });

  it("refuses expired and unknown tokens", () => {
    const t = issueLoginToken(db, T0);
    expect(consumeLoginToken(db, t, plus(T0, 16))).toBeNull();
    expect(consumeLoginToken(db, "nope", T0)).toBeNull();
  });

  it("issuing a new token invalidates older unused ones", () => {
    const a = issueLoginToken(db, T0);
    const b = issueLoginToken(db, plus(T0, 1));
    expect(consumeLoginToken(db, a, plus(T0, 2))).toBeNull();
    expect(consumeLoginToken(db, b, plus(T0, 2))).not.toBeNull();
  });

  it("two consumes of one token give exactly one success", () => {
    const t = issueLoginToken(db, T0);
    const second = openPortalDb({ AI_DIGEST_ROOT: root });
    const r = [consumeLoginToken(db, t, plus(T0, 1)), consumeLoginToken(second, t, plus(T0, 1))];
    second.close();
    expect(r.filter((x) => x !== null)).toHaveLength(1);
  });

  it("stores only hashes", () => {
    const t = issueLoginToken(db, T0);
    const s = consumeLoginToken(db, t, plus(T0, 1))!;
    const dump = JSON.stringify([
      db.prepare("SELECT * FROM login_tokens").all(),
      db.prepare("SELECT * FROM sessions").all(),
    ]);
    expect(dump).not.toContain(t);
    expect(dump).not.toContain(s);
    expect(dump).toContain(createHash("sha256").update(t).digest("hex"));
  });
});

describe("sessions", () => {
  it("expire after 30 days and can be deleted", () => {
    const s = consumeLoginToken(db, issueLoginToken(db, T0), T0)!;
    expect(findSession(db, s, plus(T0, 29 * 1440))).toBe(true);
    expect(findSession(db, s, plus(T0, 31 * 1440))).toBe(false);
    deleteSession(db, s);
    expect(findSession(db, s, T0)).toBe(false);
    expect(findSession(db, "unknown", T0)).toBe(false);
  });
});

describe("throttle and cleanup", () => {
  it("allows 3 per 15 minutes, then throttles; the window slides", () => {
    expect(LINK_LIMITS).toEqual({ per15min: 3, per24h: 10 });
    expect([1, 2, 3].map(() => recordLinkRequest(db, T0, LINK_LIMITS))).toEqual(["ok", "ok", "ok"]);
    expect(recordLinkRequest(db, plus(T0, 5), LINK_LIMITS)).toBe("throttled");
    expect(recordLinkRequest(db, plus(T0, 16), LINK_LIMITS)).toBe("ok");
  });

  it("caps 10 per 24 hours", () => {
    for (let i = 0; i < 10; i++) {
      expect(recordLinkRequest(db, plus(T0, i * 20), LINK_LIMITS)).toBe("ok");
    }
    expect(recordLinkRequest(db, plus(T0, 10 * 20), LINK_LIMITS)).toBe("throttled");
  });

  it("prunes expired tokens, sessions and old request rows", () => {
    const s = consumeLoginToken(db, issueLoginToken(db, T0), T0)!;
    issueLoginToken(db, T0);
    recordLinkRequest(db, T0, LINK_LIMITS);
    pruneExpired(db, plus(T0, 31 * 1440));
    for (const t of ["login_tokens", "sessions", "login_requests"]) {
      expect(db.prepare(`SELECT count(*) AS n FROM ${t}`).get()).toEqual({ n: 0 });
    }
    expect(findSession(db, s, T0)).toBe(false);
  });
});
