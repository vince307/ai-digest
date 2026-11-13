import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase, probeDatabase } from "./open";
import { probePortalDb } from "./portal-auth";

let dir: string;
let t1: string; // track with 0001
let t2: string; // track with 0001 + 0002
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "probe-"));
  t1 = join(dir, "t1");
  t2 = join(dir, "t2");
  for (const t of [t1, t2]) mkdirSync(t);
  writeFileSync(join(t1, "0001_a.sql"), "CREATE TABLE a (x);");
  writeFileSync(join(t2, "0001_a.sql"), "CREATE TABLE a (x);");
  writeFileSync(join(t2, "0002_b.sql"), "CREATE TABLE b (x);");
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
const err = (code: string) => Object.assign(new Error(`injected ${code}`), { code });
const throwing = (code: string) => () => {
  throw err(code);
};

function snapshot(path: string) {
  // Never open `path` itself: even a read-only handle leaves -wal/-shm behind and would hide the probe's own traces.
  const st = statSync(path);
  const files = readdirSync(join(path, "..")).sort();
  const copy = join(mkdtempSync(join(tmpdir(), "probe-snap-")), "copy.db");
  copyFileSync(path, copy);
  const raw = new Database(copy, { readonly: true });
  const version = raw.pragma("user_version", { simple: true });
  const mode = raw.pragma("journal_mode", { simple: true });
  const tables = raw.prepare("SELECT name FROM sqlite_master ORDER BY name").all();
  raw.close();
  rmSync(join(copy, ".."), { recursive: true, force: true });
  return { mtime: st.mtimeMs, size: st.size, sha: sha(path), version, mode, tables, files };
}

/** A file made by `openDatabase` (WAL, the production shape) on track t1, closed. */
function walFile(): string {
  const path = join(dir, "state", "portal.db");
  openDatabase(path, t1).close();
  return path;
}

describe("probeDatabase", () => {
  it("an absent file answers {0, n} and creates nothing, not even the missing directories", () => {
    const path = join(dir, "data", "portal", "portal.db");
    expect(probeDatabase(path, t2)).toEqual({ version: 0, target: 2 });
    expect(readdirSync(dir).sort()).toEqual(["t1", "t2"]);
  });

  it("an absent file with an existing directory leaves the directory empty", () => {
    mkdirSync(join(dir, "state"));
    expect(probeDatabase(join(dir, "state", "portal.db"), t2)).toEqual({ version: 0, target: 2 });
    expect(readdirSync(join(dir, "state"))).toEqual([]);
  });

  it("an absent file with a bad track reads MIGRATION_FAILED", () => {
    writeFileSync(join(t2, "0002_b.sql"), "CREATE TABL oops(x);");
    expect(() => probeDatabase(join(dir, "none.db"), t2)).toThrow(expect.objectContaining({ code: "MIGRATION_FAILED" }));
  });

  it("an existing rollback-journal file at 1 answers {1, 2} and is left byte for byte as it was", () => {
    const path = join(dir, "plain.db");
    const raw = new Database(path);
    raw.exec("CREATE TABLE a (x); PRAGMA user_version = 1;");
    raw.close();
    const before = snapshot(path);
    expect(probeDatabase(path, t2)).toEqual({ version: 1, target: 2 });
    expect(snapshot(path)).toEqual(before);
  });

  it("a WAL file made by openDatabase (production shape) is left unchanged: sha, mtime, version, journal mode, no -wal/-shm", () => {
    const path = walFile();
    const before = snapshot(path);
    expect(before.mode).toBe("wal");
    expect(probeDatabase(path, t2)).toEqual({ version: 1, target: 2 });
    const after = snapshot(path);
    expect(after).toEqual(before);
    expect(after.files).toEqual(["portal.db"]);
  });

  it("a WAL file with the portal's own handle still open is neither checkpointed nor closed under it", () => {
    const path = walFile();
    const live = openDatabase(path, t1);
    try {
      live.prepare("INSERT INTO a (x) VALUES (1)").run();
      const walBefore = sha(`${path}-wal`);
      expect(probeDatabase(path, t2)).toEqual({ version: 1, target: 2 });
      expect(sha(`${path}-wal`)).toBe(walBefore);
      expect(live.prepare("SELECT count(*) AS n FROM a").get()).toEqual({ n: 1 });
      expect(live.prepare("SELECT name FROM sqlite_master WHERE name = 'b'").get()).toBeUndefined();
      live.prepare("INSERT INTO a (x) VALUES (2)").run();
    } finally {
      live.close();
    }
  });

  it("a bad pending migration reads MIGRATION_FAILED and user_version stays 1", () => {
    const path = walFile();
    writeFileSync(join(t2, "0002_b.sql"), "CREATE TABL oops(x);");
    const before = snapshot(path);
    expect(() => probeDatabase(path, t2)).toThrow(expect.objectContaining({ code: "MIGRATION_FAILED" }));
    expect(snapshot(path)).toEqual(before);
    expect(before.version).toBe(1);
  });

  it("a database newer than the track is DB_TOO_NEW", () => {
    const path = walFile();
    const raw = new Database(path);
    raw.pragma("user_version = 3");
    raw.close();
    expect(() => probeDatabase(path, t2)).toThrow(expect.objectContaining({ code: "DB_TOO_NEW" }));
  });

  it("a gap in the track is MIGRATION_GAP before any file is touched", () => {
    rmSync(join(t2, "0002_b.sql"));
    writeFileSync(join(t2, "0003_c.sql"), "CREATE TABLE c (x);");
    expect(() => probeDatabase(join(dir, "none.db"), t2)).toThrow(expect.objectContaining({ code: "MIGRATION_GAP" }));
  });

  it("bytes that are not a database read SQLITE_NOTADB", () => {
    const path = join(dir, "junk.db");
    writeFileSync(path, "this is definitely not a sqlite database file, ".repeat(40));
    expect(() => probeDatabase(path, t2)).toThrow(expect.objectContaining({ code: "SQLITE_NOTADB" }));
  });

  it("a second writer holding the lock reads SQLITE_BUSY within the short timeout", () => {
    const path = walFile();
    const holder = openDatabase(path, t1);
    holder.exec("BEGIN IMMEDIATE");
    try {
      expect(() => probeDatabase(path, t2, { busyTimeoutMs: 50 })).toThrow(expect.objectContaining({ code: "SQLITE_BUSY" }));
    } finally {
      holder.exec("ROLLBACK");
      holder.close();
    }
  });

  it.skipIf(process.getuid?.() === 0)("a 0444 file reads SQLITE_READONLY (the write is the proof, BEGIN IMMEDIATE alone passes)", () => {
    const path = join(dir, "ro.db");
    const raw = new Database(path);
    raw.exec("CREATE TABLE a (x); PRAGMA user_version = 1;");
    raw.close();
    chmodSync(path, 0o444);
    // t1 has nothing pending: the rolled-back user_version write is the only thing that can show the file is read-only.
    expect(() => probeDatabase(path, t1)).toThrow(expect.objectContaining({ code: expect.stringMatching(/^SQLITE_READONLY/) }));
  });

  it("an injected SQLITE_READONLY from open keeps its code", () => {
    const path = walFile();
    expect(() => probeDatabase(path, t2, { open: throwing("SQLITE_READONLY") })).toThrow(expect.objectContaining({ code: "SQLITE_READONLY" }));
  });

  it("filesystem and native faults keep their own code: EACCES/EROFS from access, EACCES from stat, ERR_DLOPEN_FAILED from open", () => {
    const absent = join(dir, "state", "portal.db");
    expect(() => probeDatabase(absent, t2, { access: throwing("EACCES") })).toThrow(expect.objectContaining({ code: "EACCES" }));
    expect(() => probeDatabase(absent, t2, { access: throwing("EROFS") })).toThrow(expect.objectContaining({ code: "EROFS" }));
    expect(() => probeDatabase(absent, t2, { stat: throwing("EACCES") })).toThrow(expect.objectContaining({ code: "EACCES" }));
    const path = walFile();
    expect(() => probeDatabase(path, t2, { open: throwing("ERR_DLOPEN_FAILED") })).toThrow(expect.objectContaining({ code: "ERR_DLOPEN_FAILED" }));
  });

  it("a path under a regular file reads ENOTDIR instead of looking absent", () => {
    writeFileSync(join(dir, "afile"), "x");
    expect(() => probeDatabase(join(dir, "afile", "portal.db"), t2)).toThrow(expect.objectContaining({ code: "ENOTDIR" }));
  });
});

describe("probePortalDb", () => {
  it("resolves the portal path from AI_DIGEST_ROOT, probes the shipped track and creates nothing", () => {
    expect(probePortalDb({ AI_DIGEST_ROOT: dir })).toEqual({ version: 0, target: 1 });
    expect(readdirSync(dir).sort()).toEqual(["t1", "t2"]);
  });

  it("refuses during next build and without a root", () => {
    expect(() => probePortalDb({ AI_DIGEST_ROOT: dir, NEXT_PHASE: "phase-production-build" })).toThrow(/build/);
    expect(() => probePortalDb({ AI_DIGEST_ROOT: "  " })).toThrow(/AI_DIGEST_ROOT/);
  });
});
