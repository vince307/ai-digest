import Database from "better-sqlite3";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { engineMigrationsDir, migrate, openDatabase, type Db } from "./open";
import { createRunStore, RUNS_KEEP, runsDbPath, runsMigrationsDir, type RunRecord } from "./runs";

let dir: string;
let db: Db;

const run = (over: Partial<RunRecord> = {}): RunRecord => ({
  mode: "daily",
  startedAt: "2026-11-13T05:00:00.000Z",
  endedAt: "2026-11-13T05:04:00.000Z",
  exit: 0,
  alert: false,
  reasons: [],
  appTag: "a".repeat(40),
  steps: [
    { name: "fetch", exit: 0, seconds: 12, skipped: false },
    { name: "transcripts", exit: 1, seconds: 30, skipped: false },
    { name: "send", exit: 0, seconds: 0, skipped: true },
  ],
  ...over,
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "runs-"));
  db = openDatabase(runsDbPath(dir), runsMigrationsDir);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("runs track", () => {
  it("lives at <root>/data/runs.db", () => {
    expect(runsDbPath("/r")).toBe(join("/r", "data", "runs.db"));
  });

  it("from empty lands on user_version 1 and is idempotent", () => {
    expect(db.pragma("user_version", { simple: true })).toBe(1);
    expect(migrate(db, runsMigrationsDir)).toBe(0);
    expect(db.pragma("user_version", { simple: true })).toBe(1);
    expect(readdirSync(runsMigrationsDir)).toEqual(["0001_runs.sql"]);
  });

  it("rejects a mode outside the enum", () => {
    expect(() => createRunStore(db).record(run({ mode: "portal" as never }))).toThrow(/CHECK/);
  });
});

describe("run store", () => {
  it("records a run with ordered steps in one transaction", () => {
    const store = createRunStore(db);
    store.record(run());
    const [daily] = Object.values(store.latestByMode());
    expect(daily).toMatchObject({ mode: "daily", exit: 0, alert: false, reasons: [], appTag: "a".repeat(40) });
    expect(daily.steps.map((s) => [s.name, s.exit, s.seconds, s.skipped])).toEqual([
      ["fetch", 0, 12, false],
      ["transcripts", 1, 30, false],
      ["send", 0, 0, true],
    ]);
  });

  it("a failing step insert leaves no run row behind", () => {
    const store = createRunStore(db);
    const bad = run({ steps: [{ name: "ok", exit: 0, seconds: 1, skipped: false }, { name: null as never, exit: 0, seconds: 1, skipped: false }] });
    expect(() => store.record(bad)).toThrow();
    expect((db.prepare("SELECT count(*) AS n FROM runs").get() as { n: number }).n).toBe(0);
  });

  it("round-trips reasons and a null alert", () => {
    const store = createRunStore(db);
    store.record(run({ mode: "check", alert: null, reasons: ["daily-stamp", "portal"], steps: [] }));
    store.record(run({ mode: "daily", alert: true, reasons: ["check-mail", "send-exit2"] }));
    const latest = store.latestByMode();
    expect(latest.check).toMatchObject({ alert: null, reasons: ["daily-stamp", "portal"], steps: [] });
    expect(latest.daily).toMatchObject({ alert: true, reasons: ["check-mail", "send-exit2"] });
  });

  it("latestByMode returns the newest run of each mode", () => {
    const store = createRunStore(db);
    store.record(run({ startedAt: "2026-11-12T05:00:00.000Z", exit: 1 }));
    store.record(run({ startedAt: "2026-11-13T05:00:00.000Z", exit: 0 }));
    store.record(run({ mode: "backup", startedAt: "2026-11-13T03:30:00.000Z", steps: [] }));
    const latest = store.latestByMode();
    expect(Object.keys(latest).sort()).toEqual(["backup", "daily"]);
    expect(latest.daily?.startedAt).toBe("2026-11-13T05:00:00.000Z");
    expect(latest.daily?.exit).toBe(0);
  });

  it("prunes per mode on a populated table and drops the steps of pruned runs", () => {
    const store = createRunStore(db);
    const at = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString();
    // seed 150 daily + 3 friday rows straight into the table, then one record() prunes
    const insert = db.prepare("INSERT INTO runs (mode, started_at, ended_at, exit, alert, reasons, app_tag) VALUES (?,?,?,?,?,?,?)");
    const step = db.prepare("INSERT INTO run_steps (run_id, seq, name, exit, seconds, skipped) VALUES (?,?,?,?,?,?)");
    for (let i = 0; i < 150; i++) {
      const id = insert.run("daily", at(i), at(i), 0, 0, "", null).lastInsertRowid;
      step.run(id, 1, "fetch", 0, 1, 0);
    }
    for (let i = 0; i < 3; i++) insert.run("friday", at(i), at(i), 0, 0, "", null);
    store.record(run({ startedAt: at(500), endedAt: at(501) }));
    const count = (mode: string) => (db.prepare("SELECT count(*) AS n FROM runs WHERE mode = ?").get(mode) as { n: number }).n;
    expect(RUNS_KEEP).toBe(100);
    expect(count("daily")).toBe(100);
    expect(count("friday")).toBe(3);
    const oldest = db.prepare("SELECT min(started_at) AS m FROM runs WHERE mode = 'daily'").get() as { m: string };
    expect(oldest.m).toBe(at(51)); // 151 rows, newest 100 kept = indices 51..150 and 500
    const orphans = db.prepare("SELECT count(*) AS n FROM run_steps WHERE run_id NOT IN (SELECT id FROM runs)").get() as { n: number };
    expect(orphans.n).toBe(0);
    const steps = db.prepare("SELECT count(*) AS n FROM run_steps").get() as { n: number };
    expect(steps.n).toBe(99 + 3); // 99 surviving seeded runs with one step each + the new run's 3
  });
});

describe("previous image tolerance", () => {
  it("a runs.db next to an engine db at v8 leaves it byte-identical and an 8-file engine track still accepts it", () => {
    const root = mkdtempSync(join(tmpdir(), "runs-root-"));
    try {
      const engine = openDatabase(join(root, "data", "ai-digest.db"), engineMigrationsDir);
      engine.close();
      const file = join(root, "data", "ai-digest.db");
      const before = readFileSync(file);
      const runs = openDatabase(runsDbPath(root), runsMigrationsDir);
      createRunStore(runs).record(run());
      runs.close();
      expect(readFileSync(file).equals(before)).toBe(true);
      // control: the byte comparison must notice a real write, not only a version change
      const ctl = join(root, "control.db");
      copyFileSync(file, ctl);
      const w = new Database(ctl);
      w.exec("CREATE TABLE zz (a); INSERT INTO zz VALUES (1)");
      w.close();
      expect(readFileSync(ctl).equals(before)).toBe(false);
      const check = new Database(file, { readonly: true });
      expect(check.pragma("user_version", { simple: true })).toBe(8);
      check.close();

      const m = join(root, "eight");
      mkdirSync(m);
      for (let i = 1; i <= 8; i++) writeFileSync(join(m, `${String(i).padStart(4, "0")}_x${i}.sql`), `CREATE TABLE IF NOT EXISTS x${i} (a);`);
      copyFileSync(file, join(root, "copy.db"));
      const old = new Database(join(root, "copy.db"));
      expect(migrate(old, m)).toBe(0);
      old.close();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
