import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDigestStore } from "./db/digests";
import { openDatabase } from "./db/open";
import { runCheckSent, type RunCheckSentDeps } from "./run-check-sent";

const REPO = resolve(__dirname, "../..");
const FRIDAY = new Date("2026-11-13T08:00:00Z"); // 2026-W46
let dir: string;
const dbPath = () => join(dir, "data", "ai-digest.db");

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-check-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function seed(week: string, markers: { sent?: string; started?: string } = {}): void {
  const db = openDatabase(dbPath());
  try {
    createDigestStore(db).saveDigest(week, `digest/${week}.md`, FRIDAY);
    if (markers.started) db.prepare("UPDATE digests SET send_started_at = ? WHERE week = ?").run(markers.started, week);
    if (markers.sent) db.prepare("UPDATE digests SET sent_at = ? WHERE week = ?").run(markers.sent, week);
  } finally {
    db.close();
  }
}

async function check(now: Date, args: string[] = [], over: Partial<RunCheckSentDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runCheckSent(
    { root: dir, openDatabase, now: () => now, out: (l) => out.push(l), err: (l) => err.push(l), ...over },
    args,
  );
  return { code, out, err };
}

describe("check-sent", () => {
  it("a sent current week prints sent and exits 0", async () => {
    seed("2026-W46", { started: "2026-11-13T07:00:00Z", sent: "2026-11-13T07:00:05Z" });
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 sent at 2026-11-13T07:00:05Z"]);
    expect(r.code).toBe(0);
  });

  it("no row prints not built and exits 1", async () => {
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 not built"]);
    expect(r.code).toBe(1);
  });

  it("a built, unsent week prints built, not sent and exits 1", async () => {
    seed("2026-W46");
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 built, not sent"]);
    expect(r.code).toBe(1);
  });

  it("a started but unconfirmed send is uncertain, never sent", async () => {
    seed("2026-W46", { started: "2026-11-13T07:00:00Z" });
    const r = await check(FRIDAY);
    expect(r.out).toEqual(["check: week=2026-W46 uncertain (send started 2026-11-13T07:00:00Z)"]);
    expect(r.code).toBe(1);
  });

  it("uses the Warsaw week: Sunday 23:30 UTC is already Monday of the next week", async () => {
    const r = await check(new Date("2026-11-15T23:30:00Z"));
    expect(r.out).toEqual(["check: week=2026-W47 not built"]);
  });

  it("an argument is a usage error and exits 2", async () => {
    const r = await check(FRIDAY, ["2026-W46"]);
    expect(r.code).toBe(2);
    expect(r.out).toEqual([]);
    expect(r.err.join("\n")).toContain("usage: check-sent");
  });

  it("a database that cannot open exits 2", async () => {
    const r = await check(FRIDAY, [], {
      openDatabase: () => {
        throw new Error("cannot open");
      },
    });
    expect(r.code).toBe(2);
    expect(r.err.join("\n")).toContain("cannot open");
  });

  it("the open failure line carries the error name and code, scrubbed (DG-3)", async () => {
    const r = await check(FRIDAY, [], {
      openDatabase: () => {
        throw Object.assign(new TypeError("cannot open http://u:s3cret@h/x"), { code: "SQLITE_CANTOPEN" });
      },
    });
    expect(r.code).toBe(2);
    expect(r.err).toEqual(["TypeError: cannot open http://***@h/x | SQLITE_CANTOPEN"]);
  });
});

describe("real entry point under tsx", () => {
  it("on an empty root prints not built, exits 1, and reads no SMTP variable", () => {
    const env: NodeJS.ProcessEnv = { ...process.env, AI_DIGEST_ROOT: dir };
    for (const n of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_TO"]) delete env[n];
    const r = spawnSync(join(REPO, "node_modules/.bin/tsx"), [join(REPO, "src/core/cli.ts"), "check-sent"], {
      cwd: dir,
      env,
      encoding: "utf8",
    });
    expect(r.stdout).toMatch(/^check: week=\d{4}-W\d{2} not built$/m);
    expect(r.status).toBe(1);
    expect(existsSync(dbPath())).toBe(true);
  }, 60_000);
});
