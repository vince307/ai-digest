import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadSources } from "./config/sources";
import { createDigestStore } from "./db/digests";
import { migrationCount, openDatabase } from "./db/open";
import { isoWeek } from "./digest/week";
import { runBackup, type RunBackupDeps } from "./run-backup";

const REPO = resolve(__dirname, "../..");
const NOW = new Date("2026-11-13T02:30:00Z");
const SOURCES = 'youtube:\n  - handle: "@someone"\nblogs: []\nfilters:\n  min_duration_sec: 180\n  max_age_days: 10\n';
let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "aidigest-runbackup-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function seedRoot(week = isoWeek(new Date()).label): void {
  mkdirSync(join(root, "digest"), { recursive: true });
  writeFileSync(join(root, "sources.yaml"), SOURCES);
  writeFileSync(join(root, "digest", `${week}.md`), "# AI Digest\n\nTreść ✓\n");
  writeFileSync(join(root, "digest", "2026-W01.md"), "# stary\n");
  writeFileSync(join(root, "digest", "notes.txt"), "not part of the set");
  const db = openDatabase(join(root, "data", "ai-digest.db"));
  const store = createDigestStore(db);
  store.saveDigest(week, `digest/${week}.md`, new Date());
  store.markSent(week, new Date());
  db.close();
}

async function backup(args: string[] = [], over: Partial<RunBackupDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code = await runBackup({ root, now: () => NOW, out: (l) => out.push(l), err: (l) => err.push(l), ...over }, args);
  return { code, out, err };
}

const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
const walk = (base: string, rel = ""): string[] =>
  readdirSync(join(base, rel), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(base, join(rel, e.name)) : [join(rel, e.name)],
  );
const snapshotDir = () => {
  const names = readdirSync(join(root, "backup-staging"));
  expect(names).toHaveLength(1);
  return join(root, "backup-staging", names[0]!);
};

describe("backup command", () => {
  it("writes exactly the fixed file set under a UTC-stamped name, with a matching SHA256SUMS and a meta file", async () => {
    seedRoot();
    const r = await backup();
    expect(r.err).toEqual([]);
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(snap.endsWith("ai-digest-20261113T023000Z")).toBe(true);
    const files = walk(snap).sort();
    const weekFile = `digest/${isoWeek(new Date()).label}.md`;
    expect(files).toEqual(["SHA256SUMS", "data/ai-digest.db", weekFile, "digest/2026-W01.md", "meta", "sources.yaml"].sort());
    const lines = readFileSync(join(snap, "SHA256SUMS"), "utf8").trimEnd().split("\n");
    expect(lines.map((l) => l.slice(66)).sort()).toEqual(files.filter((f) => f !== "SHA256SUMS"));
    for (const l of lines) {
      expect(l).toMatch(/^[0-9a-f]{64} {2}\S+$/);
      expect(l.slice(0, 64)).toBe(sha(join(snap, l.slice(66))));
    }
    const meta = readFileSync(join(snap, "meta"), "utf8");
    expect(meta).toMatch(new RegExp(`^user_version=${migrationCount()}$`, "m"));
    expect(meta).toMatch(/^digests=1$/m);
    expect(r.out).toHaveLength(1);
    expect(r.out[0]).toMatch(
      new RegExp(`^backup: name=ai-digest-20261113T023000Z user_version=${migrationCount()} integrity=ok db_bytes=\\d+ files=6$`),
    );
  });

  it("clears stale staging content first, and leaves the live database file alone", async () => {
    seedRoot();
    mkdirSync(join(root, "backup-staging", "ai-digest-20200101T000000Z"), { recursive: true });
    writeFileSync(join(root, "backup-staging", "junk"), "x");
    const before = sha(join(root, "data", "ai-digest.db"));
    expect((await backup()).code).toBe(0);
    expect(readdirSync(join(root, "backup-staging"))).toEqual(["ai-digest-20261113T023000Z"]);
    expect(sha(join(root, "data", "ai-digest.db"))).toBe(before);
  });

  it("exits 2 on a missing database, a missing sources.yaml, and any argument", async () => {
    const none = await backup();
    expect(none.code).toBe(2);
    expect(none.err[0]).toMatch(/^backup: failed \| /);
    seedRoot();
    rmSync(join(root, "sources.yaml"));
    expect((await backup()).code).toBe(2);
    writeFileSync(join(root, "sources.yaml"), SOURCES);
    const arg = await backup(["x"]);
    expect(arg.code).toBe(2);
    expect(arg.err).toEqual(["usage: backup"]);
  });

  it("exits 1 and leaves no directory under the final name when the copy fails verification", async () => {
    seedRoot();
    const r = await backup([], {
      snapshot: () => {
        throw new SnapshotVerifyErrorForTest("integrity_check: bad page");
      },
    });
    expect(r.code).toBe(1);
    expect(r.err[0]).toMatch(/^backup: failed \| .*integrity_check/);
    expect(readdirSync(join(root, "backup-staging")).filter((n) => /^ai-digest-\d{8}T\d{6}Z$/.test(n))).toEqual([]);
  });
});

import { SnapshotVerifyError } from "./db/backup";
class SnapshotVerifyErrorForTest extends SnapshotVerifyError {}

describe("restore proof through the real entry point", () => {
  function run(restored: string, command: string) {
    const env: NodeJS.ProcessEnv = { ...process.env, AI_DIGEST_ROOT: restored };
    for (const n of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM", "MAIL_TO"]) delete env[n];
    return spawnSync(join(REPO, "node_modules/.bin/tsx"), [join(REPO, "src/core/cli.ts"), command], {
      cwd: restored,
      env,
      encoding: "utf8",
    });
  }

  it("a snapshot copied elsewhere is a working AI_DIGEST_ROOT: sent week, same files, same sources", async () => {
    // The tsx child uses the real clock, so the seeded week must be the real current week: one retry on a week crossing.
    for (let attempt = 0; attempt < 2; attempt++) {
      rmSync(root, { recursive: true, force: true });
      mkdirSync(root, { recursive: true });
      const week = isoWeek(new Date()).label;
      seedRoot(week);
      expect((await backup()).code).toBe(0);
      const restored = mkdtempSync(join(tmpdir(), "aidigest-restored-"));
      try {
        cpSync(snapshotDir(), restored, { recursive: true });
        // Byte-equal copies of what cannot be rebuilt, and a source list the engine accepts.
        expect(sha(join(restored, "sources.yaml"))).toBe(sha(join(root, "sources.yaml")));
        expect(loadSources(join(restored, "sources.yaml")).youtube).toHaveLength(1);
        for (const f of ["2026-W01.md", `${week}.md`]) {
          expect(existsSync(join(restored, "digest", f))).toBe(true);
          expect(sha(join(restored, "digest", f))).toBe(sha(join(root, "digest", f)));
        }
        const c = run(restored, "check-sent");
        const b = run(restored, "build-digest");
        if (isoWeek(new Date()).label !== week && attempt === 0) continue;
        expect(c.stderr).toBe("");
        expect(c.stdout).toMatch(new RegExp(`^check: week=${week} sent at \\S+$`, "m"));
        expect(c.status).toBe(0);
        expect(b.stdout).toContain(`build-digest: week=${week} already sent; nothing added`);
        return;
      } finally {
        rmSync(restored, { recursive: true, force: true });
      }
    }
  }, 120_000);
});
