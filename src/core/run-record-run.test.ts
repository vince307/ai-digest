import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "./db/open";
import { runsDbPath, runsMigrationsDir } from "./db/runs";
import { defaultRunRecordRunDeps, runRecordRun } from "./run-record-run";

const TAG = "0123456789abcdef0123456789abcdef01234567";
const FULL = [
  "--mode", "daily", "--started", "1700000000", "--ended", "1700000100", "--exit", "0", "--tag", TAG,
  "--alert", "no", "--step", "check-mail:0:3", "--step", "transcripts:0:0:skipped",
];

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "aidigest-record-run-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

async function record(args: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runRecordRun({ ...defaultRunRecordRunDeps(root), out: (l) => out.push(l), err: (l) => err.push(l) }, args);
  return { code, out, err };
}

/** Replaces the value following `flag` (or appends the pair). */
function withArg(flag: string, value: string): string[] {
  const a = [...FULL];
  const i = a.indexOf(flag);
  if (i >= 0) a[i + 1] = value;
  else a.push(flag, value);
  return a;
}

function rows(): { runs: unknown[]; steps: unknown[] } {
  const db = openDatabase(runsDbPath(root), runsMigrationsDir);
  try {
    return {
      runs: db.prepare("SELECT mode, started_at, ended_at, exit, alert, reasons, app_tag FROM runs").all(),
      steps: db.prepare("SELECT name, exit, seconds, skipped FROM run_steps ORDER BY seq").all(),
    };
  } finally {
    db.close();
  }
}

describe("record-run", () => {
  it("a full valid argv stores the run and its steps and prints the summary line", async () => {
    const r = await record([...FULL, "--reasons", "fetch-exit2,db-write"]);
    expect(r.err).toEqual([]);
    expect(r.out).toEqual(["record-run: ok mode=daily steps=2"]);
    expect(r.code).toBe(0);
    const { runs, steps } = rows();
    expect(runs).toEqual([
      { mode: "daily", started_at: "2023-11-14T22:13:20.000Z", ended_at: "2023-11-14T22:15:00.000Z", exit: 0, alert: 0, reasons: "fetch-exit2,db-write", app_tag: TAG },
    ]);
    expect(steps).toEqual([
      { name: "check-mail", exit: 0, seconds: 3, skipped: 0 },
      { name: "transcripts", exit: 0, seconds: 0, skipped: 1 },
    ]);
  });

  it("a mode with no alert decision stores alert NULL", async () => {
    const r = await record(["--mode", "backup", "--started", "1", "--ended", "2", "--exit", "0", "--tag", TAG]);
    expect(r.code).toBe(0);
    expect(rows().runs).toMatchObject([{ mode: "backup", alert: null, reasons: "" }]);
  });

  it.each([
    ["a mode outside the enum", withArg("--mode", "portal")],
    ["tuesday (runs.db has no such value; the wrapper records a Tuesday run as friday)", withArg("--mode", "tuesday")],
    ["a non-numeric epoch", withArg("--started", "yesterday")],
    ["an exit above 255", withArg("--exit", "256")],
    ["a tag that is not 40 hex", withArg("--tag", "abc123")],
    ["a reason with a space", withArg("--reasons", "a b")],
    ["a reason with =", withArg("--reasons", "a=b")],
    ["a secret-shaped reason", withArg("--reasons", "sk-ant-api03-abcdef")],
    ["a URL as a reason", withArg("--reasons", "https://example.com/x")],
    ["a step with a colon in the name", withArg("--step", "x:y:1:2:3")],
    ["a step name with a space", withArg("--step", "x y:0:1")],
    ["an unknown flag", withArg("--note", "free text")],
    ["an alert word outside yes|no", withArg("--alert", "maybe")],
  ])("%s is refused with usage and nothing is written", async (_name, args) => {
    const r = await record(args);
    expect(r.code).toBe(2);
    expect(r.err[0]).toMatch(/^usage: record-run /);
    expect(r.out).toEqual([]);
    expect(existsSync(runsDbPath(root))).toBe(false);
  });

  it("more than 32 steps or 16 reasons is refused", async () => {
    const steps = Array.from({ length: 33 }, () => ["--step", "a:0:1"]).flat();
    expect((await record([...FULL, ...steps])).code).toBe(2);
    const reasons = Array.from({ length: 17 }, (_, i) => `r${i}`).join(",");
    expect((await record([...FULL, "--reasons", reasons])).code).toBe(2);
  });

  it("a database that cannot be opened exits 2 with `record-run: failed | <code>`", async () => {
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, "data"), "not a directory");
    chmodSync(join(root, "data"), 0o600);
    const r = await record(FULL);
    expect(r.code).toBe(2);
    expect(r.err).toHaveLength(1);
    expect(r.err[0]).toMatch(/^record-run: failed \| \S+/);
  });
});
