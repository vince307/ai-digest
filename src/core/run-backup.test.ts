import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadSources } from "./config/sources";
import { chatMigrationsDir, closeChatDbs, createThread, appendUserMessage } from "./db/chat";
import { closeSettingsDbs, settingsMigrationsDir } from "./db/settings";
import { savePromptVersion } from "./settings/operations";
import { demoMigrationsDir } from "./db/demo";
import { closeGuestsDbs, guestsMigrationsDir } from "./db/guests";
import { closeNewsletterDbs, newsletterMigrationsDir, openNewsletterWriter, recordSignup } from "./db/newsletter";
import { closeUsageDbs, recordCall, usageMigrationsDir } from "./db/usage";
import { closeShareDbs, createShare, shareMigrationsDir } from "./db/share";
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
  // A legacy week is sent on Friday to Sunday: a Monday to Thursday sent_at with no edition rows reads as a lost Tuesday
  // edition (`orphanedEditions`), which this proof about an ordinary restore must not depend on the weekday of the run.
  const now = new Date();
  const saturday = new Date(now.getTime() + (5 - ((now.getUTCDay() + 6) % 7)) * 86_400_000);
  saturday.setUTCHours(12, 0, 0, 0);
  store.markSent(week, saturday);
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

  it("data store: snapshot sources.yaml carries the data file under the same name", async () => {
    seedRoot();
    const stored = SOURCES.replace("@someone", "@stored");
    writeFileSync(join(root, "data", "sources.yaml"), stored);
    expect((await backup()).code).toBe(0);
    const snap = snapshotDir();
    expect(readFileSync(join(snap, "sources.yaml"), "utf8")).toBe(stored);
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^sources_store=data$/m);
    const names = (await Promise.resolve(walk(snap))).sort();
    expect(names).toContain("sources.yaml");
    expect(names).not.toContain("data/sources.yaml");
  });

  it("root store: meta says sources_store=root", async () => {
    seedRoot();
    expect((await backup()).code).toBe(0);
    expect(readFileSync(join(snapshotDir(), "meta"), "utf8")).toMatch(/^sources_store=root$/m);
  });

  it("a data-store root with no root file still backs up", async () => {
    seedRoot();
    writeFileSync(join(root, "data", "sources.yaml"), SOURCES);
    rmSync(join(root, "sources.yaml"));
    expect((await backup()).code).toBe(0);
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

describe("backup with chat.db", () => {
  const env = () => ({ AI_DIGEST_ROOT: root });
  afterEach(() => closeChatDbs());

  it("without chat.db the file set, sums names and backup line keep today's shape and meta says chat_db=absent", async () => {
    seedRoot();
    const r = await backup();
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).not.toContain("data/chat.db");
    expect(readFileSync(join(snap, "SHA256SUMS"), "utf8")).not.toContain("chat.db");
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^chat_db=absent$/m);
    expect(r.out[0]).toMatch(/ files=6$/);
  });

  it("with chat.db the snapshot carries a verified copy, its sums line and the chat meta keys", async () => {
    seedRoot();
    const t = createThread(env(), "item-1", "Wątek", NOW);
    appendUserMessage(env(), t, "pytanie", NOW);
    closeChatDbs();
    const r = await backup();
    expect(r.err).toEqual([]);
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).toContain("data/chat.db");
    const sums = readFileSync(join(snap, "SHA256SUMS"), "utf8");
    expect(sums).toContain(`${sha(join(snap, "data", "chat.db"))}  data/chat.db`);
    const meta = readFileSync(join(snap, "meta"), "utf8");
    expect(meta).toMatch(/^chat_user_version=1$/m);
    expect(meta).toMatch(/^chat_threads=1$/m);
    expect(meta).toMatch(/^chat_messages=1$/m);
    expect(meta).not.toMatch(/chat_db=absent/);
    expect(r.out[0]).toMatch(/ files=7$/);
    expect(r.out[0]).toContain(`user_version=${migrationCount()}`);
  });

  it("a chat.db newer than the code is left out with chat_db=too_new; the rest of the snapshot is written", async () => {
    seedRoot();
    const db = openDatabase(join(root, "data", "chat.db"), chatMigrationsDir);
    db.pragma("user_version = 2");
    db.close();
    const r = await backup();
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).not.toContain("data/chat.db");
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^chat_db=too_new$/m);
    expect(readFileSync(join(snap, "SHA256SUMS"), "utf8")).not.toContain("chat.db");
    // Visible to the wrapper, which alarms on it (impl-review: no silent loss of a backed-up store).
    expect(r.out).toEqual([expect.stringMatching(/^backup: name=/), "backup: skipped=chat reason=too_new"]);
  });

  it("no store skipped: one line only", async () => {
    seedRoot();
    const r = await backup();
    expect(r.out).toHaveLength(1);
    expect(r.out.join("\n")).not.toContain("skipped=");
  });
});

describe("backup with share.db", () => {
  const env = () => ({ AI_DIGEST_ROOT: root });
  afterEach(() => closeShareDbs());

  it("without share.db the file set and sums names are exactly today's and meta says share_db=absent", async () => {
    seedRoot();
    const r = await backup();
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).not.toContain("data/share.db");
    expect(readFileSync(join(snap, "SHA256SUMS"), "utf8")).not.toContain("share.db");
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^share_db=absent$/m);
    expect(r.out[0]).toMatch(/ files=6$/);
    expect(existsSync(join(root, "data", "share.db"))).toBe(false);
  });

  it("with share.db the snapshot carries a verified copy, its sums line and the share meta keys", async () => {
    seedRoot();
    createShare(env(), { itemId: "item-1", threadId: 1, language: "en", model: null }, NOW);
    closeShareDbs();
    const r = await backup();
    expect(r.err).toEqual([]);
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).toContain("data/share.db");
    expect(readFileSync(join(snap, "SHA256SUMS"), "utf8")).toContain(`${sha(join(snap, "data", "share.db"))}  data/share.db`);
    const meta = readFileSync(join(snap, "meta"), "utf8");
    expect(meta).toMatch(/^share_user_version=1$/m);
    expect(meta).toMatch(/^share_shares=1$/m);
    expect(meta).not.toMatch(/share_db=absent/);
    expect(r.out[0]).toMatch(/ files=7$/);
  });

  it("a share.db newer than the code is left out with share_db=too_new; the rest of the snapshot is written", async () => {
    seedRoot();
    const db = openDatabase(join(root, "data", "share.db"), shareMigrationsDir);
    db.pragma("user_version = 2");
    db.close();
    const r = await backup();
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).not.toContain("data/share.db");
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^share_db=too_new$/m);
    expect(readFileSync(join(snap, "SHA256SUMS"), "utf8")).not.toContain("share.db");
  });
});

describe("backup with settings.db", () => {
  const env = () => ({ AI_DIGEST_ROOT: root });
  afterEach(() => closeSettingsDbs());

  it("without settings.db the file set and sums names are exactly today's and meta says settings_db=absent", async () => {
    seedRoot();
    const r = await backup();
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).not.toContain("data/settings.db");
    expect(readFileSync(join(snap, "SHA256SUMS"), "utf8")).not.toContain("settings.db");
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^settings_db=absent$/m);
    expect(r.out[0]).toMatch(/ files=6$/);
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
  });

  it("with settings.db the snapshot carries a verified copy, its sums line and the settings meta keys", async () => {
    seedRoot();
    savePromptVersion(env(), "summarise", "Prompt", NOW);
    closeSettingsDbs();
    const r = await backup();
    expect(r.err).toEqual([]);
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).toContain("data/settings.db");
    expect(readFileSync(join(snap, "SHA256SUMS"), "utf8")).toContain(`${sha(join(snap, "data", "settings.db"))}  data/settings.db`);
    const meta = readFileSync(join(snap, "meta"), "utf8");
    expect(meta).toMatch(/^settings_user_version=1$/m);
    expect(meta).toMatch(/^settings_versions=1$/m);
    expect(meta).not.toMatch(/settings_db=absent/);
    expect(r.out[0]).toMatch(/ files=7$/);
  });

  it("a settings.db newer than the code is left out with settings_db=too_new; the rest of the snapshot is written", async () => {
    seedRoot();
    const db = openDatabase(join(root, "data", "settings.db"), settingsMigrationsDir);
    db.pragma("user_version = 2");
    db.close();
    const r = await backup();
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).not.toContain("data/settings.db");
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^settings_db=too_new$/m);
    expect(readFileSync(join(snap, "SHA256SUMS"), "utf8")).not.toContain("settings.db");
  });
});

// The regexes the CURRENTLY installed wrapper (ai-digest-run.sh) and Pi pull script hold, frozen from main before
// usage-metering (`git show main:deploy/systemd/ai-digest-run.sh`, `deploy/home/ai-digest-pull.sh`). An old wrapper refuses
// any other name, so a snapshot with usage.db before the reinstall would fail every backup.
const OLD_SNAP_FILE_RE = /^(data\/(ai-digest|chat|share|settings)\.db|sources\.yaml|meta|SHA256SUMS|digest\/[0-9]{4}-W[0-9]{2}\.md)$/;
const OLD_SUMS_LINE_RE = /^[0-9a-f]{64} {2}(data\/(ai-digest|chat|share|settings)\.db|sources\.yaml|meta|digest\/[0-9]{4}-W[0-9]{2}\.md)$/;

describe("backup with usage.db (opt-in)", () => {
  const env = { AI_DIGEST_ROOT: "" };
  afterEach(() => closeUsageDbs());
  function seedUsage(): void {
    env.AI_DIGEST_ROOT = root;
    recordCall(env, { measured: "full", model: "m", input: 1, output: 2, cacheRead: 0, cacheCreation: 0, costUsd: 0.1, numTurns: 1, durationMs: 5, isError: false, subtype: "success", source: "chat", outcome: "ok", threadId: 1 }, NOW);
    closeUsageDbs();
  }

  it("old wrapper (no flag): a present usage.db stays out, meta says not_requested, and the OLD regexes accept the snapshot", async () => {
    seedRoot();
    seedUsage();
    const r = await backup([], { env: {} });
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    const names = walk(snap);
    expect(names).not.toContain("data/usage.db");
    const sums = readFileSync(join(snap, "SHA256SUMS"), "utf8");
    expect(sums).not.toContain("usage");
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^usage_db=not_requested$/m);
    for (const n of names) expect(n, n).toMatch(OLD_SNAP_FILE_RE);
    for (const l of sums.split("\n").filter(Boolean)) expect(l, l).toMatch(OLD_SUMS_LINE_RE);
    expect(r.out[0]).toMatch(/ files=6$/);
  });

  it("the old regexes refuse usage.db: why the flag must stay off until the wrapper is reinstalled", () => {
    expect("data/usage.db").not.toMatch(OLD_SNAP_FILE_RE);
    expect(`${"a".repeat(64)}  data/usage.db`).not.toMatch(OLD_SUMS_LINE_RE);
  });

  it("flag set: usage.db is snapshotted, verified and counted in meta and sums", async () => {
    seedRoot();
    seedUsage();
    const r = await backup([], { env: { AI_DIGEST_BACKUP_USAGE: "1" } });
    expect(r.err).toEqual([]);
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).toContain("data/usage.db");
    expect(readFileSync(join(snap, "SHA256SUMS"), "utf8")).toContain(`${sha(join(snap, "data", "usage.db"))}  data/usage.db`);
    const meta = readFileSync(join(snap, "meta"), "utf8");
    expect(meta).toMatch(/^usage_user_version=1$/m);
    expect(meta).toMatch(/^usage_calls=1$/m);
    expect(meta).not.toMatch(/usage_db=/);
    expect(r.out[0]).toMatch(/ files=7$/);
  });

  it("no file: meta says usage_db=absent and nothing is created, flag or not", async () => {
    seedRoot();
    const r = await backup([], { env: { AI_DIGEST_BACKUP_USAGE: "1" } });
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^usage_db=absent$/m);
    expect(walk(snap)).not.toContain("data/usage.db");
    expect(existsSync(join(root, "data", "usage.db"))).toBe(false);
  });

  it("a flag other than 1 does not opt in", async () => {
    seedRoot();
    seedUsage();
    const r = await backup([], { env: { AI_DIGEST_BACKUP_USAGE: "yes" } });
    expect(r.code).toBe(0);
    expect(walk(snapshotDir())).not.toContain("data/usage.db");
  });

  it("a usage.db newer than the code is left out with usage_db=too_new even with the flag", async () => {
    seedRoot();
    const db = openDatabase(join(root, "data", "usage.db"), usageMigrationsDir);
    db.pragma("user_version = 99");
    db.close();
    const r = await backup([], { env: { AI_DIGEST_BACKUP_USAGE: "1" } });
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).not.toContain("data/usage.db");
    expect(readFileSync(join(snap, "meta"), "utf8")).toMatch(/^usage_db=too_new$/m);
  });
});

// The regexes of the installed wrapper and the Pi pull script before newsletter-signup (usage included, people not).
const USAGE_SNAP_FILE_RE = /^(data\/(ai-digest|chat|share|settings|usage)\.db|sources\.yaml|meta|SHA256SUMS|digest\/[0-9]{4}-W[0-9]{2}\.md)$/;
const USAGE_SUMS_LINE_RE = /^[0-9a-f]{64} {2}(data\/(ai-digest|chat|share|settings|usage)\.db|sources\.yaml|meta|digest\/[0-9]{4}-W[0-9]{2}\.md)$/;

describe("backup with guests.db and newsletter.db (opt-in, AI_DIGEST_BACKUP_PEOPLE)", () => {
  const env = () => ({ AI_DIGEST_ROOT: root });
  afterEach(() => {
    closeGuestsDbs();
    closeNewsletterDbs();
  });
  function seedPeople(): void {
    const g = openDatabase(join(root, "data", "guests.db"), guestsMigrationsDir);
    g.prepare("INSERT INTO guests (address, state, invited_at) VALUES ('g@example.test', 'invited', '2026-11-13T00:00:00Z')").run();
    g.close();
    const w = openNewsletterWriter(env());
    recordSignup(w, "s@example.test", NOW);
    closeNewsletterDbs();
  }

  it("no flag: both files stay out, meta says not_requested, and the frozen pre-people regexes accept the snapshot", async () => {
    seedRoot();
    seedPeople();
    const r = await backup([], { env: { AI_DIGEST_BACKUP_USAGE: "1" } });
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    const names = walk(snap);
    const sums = readFileSync(join(snap, "SHA256SUMS"), "utf8");
    expect(names.join()).not.toMatch(/guests|newsletter/);
    expect(sums).not.toMatch(/guests|newsletter/);
    const meta = readFileSync(join(snap, "meta"), "utf8");
    expect(meta).toMatch(/^guests_db=not_requested$/m);
    expect(meta).toMatch(/^newsletter_db=not_requested$/m);
    for (const n of names) expect(n, n).toMatch(USAGE_SNAP_FILE_RE);
    for (const l of sums.split("\n").filter(Boolean)) expect(l, l).toMatch(USAGE_SUMS_LINE_RE);
    for (const n of ["data/guests.db", "data/newsletter.db"]) expect(n).not.toMatch(USAGE_SNAP_FILE_RE);
  });

  it("flag set: both files are snapshotted, verified, summed and counted in meta (counts only)", async () => {
    seedRoot();
    seedPeople();
    const r = await backup([], { env: { AI_DIGEST_BACKUP_PEOPLE: "1" } });
    expect(r.err).toEqual([]);
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).toEqual(expect.arrayContaining(["data/guests.db", "data/newsletter.db"]));
    const sums = readFileSync(join(snap, "SHA256SUMS"), "utf8");
    expect(sums).toContain(`${sha(join(snap, "data", "guests.db"))}  data/guests.db`);
    expect(sums).toContain(`${sha(join(snap, "data", "newsletter.db"))}  data/newsletter.db`);
    const meta = readFileSync(join(snap, "meta"), "utf8");
    expect(meta).toMatch(/^guests_user_version=1$/m);
    expect(meta).toMatch(/^guests_guests=1$/m);
    expect(meta).toMatch(/^newsletter_user_version=1$/m);
    expect(meta).toMatch(/^newsletter_subscribers=1$/m);
    expect(meta).not.toContain("example.test");
  });

  it("no file: meta says absent for both, flag or not, and nothing is created", async () => {
    seedRoot();
    const r = await backup([], { env: { AI_DIGEST_BACKUP_PEOPLE: "1" } });
    expect(r.code).toBe(0);
    const meta = readFileSync(join(snapshotDir(), "meta"), "utf8");
    expect(meta).toMatch(/^guests_db=absent$/m);
    expect(meta).toMatch(/^newsletter_db=absent$/m);
    expect(existsSync(join(root, "data", "guests.db"))).toBe(false);
    expect(existsSync(join(root, "data", "newsletter.db"))).toBe(false);
  });

  it("a flag other than 1 does not opt in", async () => {
    seedRoot();
    seedPeople();
    await backup([], { env: { AI_DIGEST_BACKUP_PEOPLE: "yes" } });
    expect(walk(snapshotDir()).join()).not.toMatch(/guests|newsletter/);
  });

  it("a present data/demo.db stays out of the snapshot and its sums, with and without the people flag (frozen file set)", async () => {
    seedRoot();
    const d = openDatabase(join(root, "data", "demo.db"), demoMigrationsDir);
    d.prepare("INSERT INTO contacts (address, consent_at, created_at) VALUES ('d@example.test', '2026-12-04T00:00:00Z', '2026-12-04T00:00:00Z')").run();
    d.close();
    for (const env of [{}, { AI_DIGEST_BACKUP_PEOPLE: "1" }]) {
      const r = await backup([], { env });
      expect(r.code).toBe(0);
      const snap = snapshotDir();
      const names = walk(snap);
      const sums = readFileSync(join(snap, "SHA256SUMS"), "utf8");
      expect(names.join()).not.toMatch(/demo/);
      expect(sums).not.toMatch(/demo/);
      expect(readFileSync(join(snap, "meta"), "utf8")).not.toContain("demo");
      for (const n of names.filter((x) => !/guests|newsletter/.test(x))) expect(n, n).toMatch(/^(data\/(ai-digest|chat|share|settings|usage|guests|newsletter)\.db|sources\.yaml|meta|SHA256SUMS|digest\/[0-9]{4}-W[0-9]{2}\.md)$/);
      rmSync(snap, { recursive: true, force: true });
    }
  });

  it.each([
    ["guests", guestsMigrationsDir],
    ["newsletter", newsletterMigrationsDir],
  ])("a %s.db newer than the code is left out with %s_db=too_new even with the flag", async (name, dir) => {
    seedRoot();
    const db = openDatabase(join(root, "data", `${name}.db`), dir);
    db.pragma("user_version = 99");
    db.close();
    const r = await backup([], { env: { AI_DIGEST_BACKUP_PEOPLE: "1" } });
    expect(r.code).toBe(0);
    const snap = snapshotDir();
    expect(walk(snap)).not.toContain(`data/${name}.db`);
    expect(readFileSync(join(snap, "meta"), "utf8")).toContain(`${name}_db=too_new`);
    expect(r.out).toContain(`backup: skipped=${name} reason=too_new`);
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
        expect(b.stdout).toContain(`build-digest: week=${week} edition=${week}-5 already sent; nothing added`);
        return;
      } finally {
        rmSync(restored, { recursive: true, force: true });
      }
    }
  }, 120_000);
});
