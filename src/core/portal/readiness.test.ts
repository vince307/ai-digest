import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../db/open";
import { openPortalDb, portalDbPath } from "../db/portal-auth";
import { chatDbPath, chatMigrationsDir } from "../db/chat";
import { shareDbPath, shareMigrationsDir } from "../db/share";
import { usageDbPath, usageMigrationsDir } from "../db/usage";
import { settingsDbPath, settingsMigrationsDir } from "../db/settings";
import { planDbPath, planMigrationsDir } from "../db/plan";
import { guestsDbPath, guestsMigrationsDir } from "../db/guests";
import { newsletterDbPath, newsletterMigrationsDir } from "../db/newsletter";
import { editionsDbPath, editionsMigrationsDir } from "../db/editions";
import { demoDbPath, demoMigrationsDir } from "../db/demo";
import { noteUsageWriteFault, noteUsageWriteOk, resetUsageWriteFaults } from "../usage/write-faults";
import { runsDbPath, runsMigrationsDir } from "../db/runs";
import { engineDbPath } from "../paths";
import { clearReadOnlyHandles } from "../db/read-only";
import type { MailTransport } from "../mail/smtp";
import { checkReadiness, resetReadinessCache, type ReadinessDeps } from "./readiness";

const SMTP_PASS = "p4ss-w0rd-Secret";
const SMTP_USER = "robot-user";
const SMTP_HOST = "smtp.secret-host.test";
const OWNER = "owner@secret-example.test";
const PUBLIC = "https://portal.secret-example.test";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "portal-ready-"));
  resetReadinessCache();
  clearReadOnlyHandles();
});
afterEach(() => {
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

/** Creates both engine databases at their full track length under `root`. */
function seedEngine(): void {
  openDatabase(engineDbPath(root)).close();
  openDatabase(runsDbPath(root), runsMigrationsDir).close();
}

const env = (extra: Record<string, string | undefined> = {}) => ({
  AI_DIGEST_ROOT: root,
  SMTP_HOST,
  SMTP_PORT: "587",
  SMTP_USER,
  SMTP_PASS,
  MAIL_FROM: "digest@secret-example.test",
  PORTAL_LOGIN_EMAIL: OWNER,
  PORTAL_PUBLIC_URL: PUBLIC,
  ...extra,
});
const okTransport = (calls: { n: number } = { n: 0 }): ReadinessDeps["createTransport"] => () => ({
  verify: async () => void calls.n++,
  sendMail: async () => undefined,
  close: () => undefined,
} as unknown as MailTransport);
const coded = (code: string) => () => {
  throw Object.assign(new Error(`boom ${SMTP_PASS} ${root}`), { code });
};
const listing = (dir: string): string[] =>
  (readdirSync(dir, { recursive: true }) as string[]).map((f) => relative(dir, join(dir, f))).sort();

describe("checkReadiness engine lines", () => {
  const bump = (path: string, v: number) => {
    const raw = new Database(path);
    raw.pragma(`user_version = ${v}`);
    raw.close();
  };

  it("both databases at full track: ok lines after smtp=, in this order", async () => {
    seedEngine();
    const r = await checkReadiness(env(), { smtp: false });
    expect(r.lines.slice(0, 4)).toEqual(["ready=yes", "config=ok", "db=ok version=0/1", "smtp=skipped"]);
    expect(r.lines[4]).toMatch(/^engine_db=ok version=\d+\/\d+$/);
    expect(r.lines[5]).toMatch(/^runs_db=ok version=\d+\/\d+$/);
    expect(r.lines).toHaveLength(18);
  });

  it("a missing runs.db is runs_db=missing; a missing engine db is its well-formed code", async () => {
    openDatabase(engineDbPath(root)).close();
    const r = await checkReadiness(env(), { smtp: false });
    expect(r.lines[4]).toMatch(/^engine_db=ok /);
    expect(r.lines[5]).toBe("runs_db=missing");
    const none = await checkReadiness(env({ AI_DIGEST_ROOT: join(root, "nope") }), { smtp: false });
    expect(none.lines[4]).toBe("engine_db=SQLITE_CANTOPEN");
  });

  it("a short track is engine_db=DB_TOO_OLD and a long one DB_TOO_NEW, ready unchanged", async () => {
    seedEngine();
    bump(engineDbPath(root), 0);
    const old = await checkReadiness(env(), { smtp: false });
    expect(old.lines[4]).toBe("engine_db=DB_TOO_OLD");
    clearReadOnlyHandles();
    bump(engineDbPath(root), 999);
    const newer = await checkReadiness(env(), { smtp: false });
    expect(newer.lines[4]).toBe("engine_db=DB_TOO_NEW");
    expect(newer.ready).toBe(true);
    expect(newer.lines[0]).toBe("ready=yes");
  });

  it("an uncoded throw is engine_db=other and the route still answers; ready is unchanged", async () => {
    const boom = () => {
      throw new Error(`boom ${SMTP_PASS} ${root}`);
    };
    const r = await checkReadiness(env(), { smtp: false }, { probeEngineDb: boom, probeRunsDb: boom });
    expect(r.lines.slice(4, 6)).toEqual(["engine_db=other", "runs_db=other"]);
    expect(r.ready).toBe(true);
    expect(r.lines.join("\n")).not.toContain(SMTP_PASS);
  });

  it("no engine root is not_configured on both lines", async () => {
    const r = await checkReadiness(env({ AI_DIGEST_ROOT: undefined }), { smtp: false });
    expect(r.lines.slice(4, 6)).toEqual(["engine_db=not_configured", "runs_db=not_configured"]);
  });

  it("ready stays yes while engine_db is not ok", async () => {
    const bad = () => {
      throw Object.assign(new Error("x"), { code: "SQLITE_CORRUPT" });
    };
    const r = await checkReadiness(env(), { smtp: false }, { probeEngineDb: bad, probeRunsDb: bad });
    expect(r.lines.slice(4, 6)).toEqual(["engine_db=SQLITE_CORRUPT", "runs_db=SQLITE_CORRUPT"]);
    expect(r.ready).toBe(true);
    expect(r.lines[0]).toBe("ready=yes");
  });

  it("never writes to the engine root (a WAL reader's -shm/-wal sidecars aside; the db files keep their sha256)", async () => {
    seedEngine();
    const files = () => listing(root).filter((f) => !/-(shm|wal)$/.test(f));
    const before = files();
    const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");
    const shas = [engineDbPath(root), runsDbPath(root)].map(sha);
    await checkReadiness(env(), { smtp: false });
    expect(files()).toEqual(before);
    expect([engineDbPath(root), runsDbPath(root)].map(sha)).toEqual(shas);
  });
});

describe("checkReadiness", () => {
  it("is ready with a good config, a current database and a working smtp", async () => {
    seedEngine();
    const r = await checkReadiness(env(), { smtp: true }, { createTransport: okTransport(), claudeExecutable: null });
    expect(r.lines).toEqual(["ready=yes", "config=ok", "db=ok version=0/1", "smtp=ok", expect.stringMatching(/^engine_db=ok version=(\d+)\/\1$/), expect.stringMatching(/^runs_db=ok version=(\d+)\/\1$/), "chat_db=absent", "share_db=absent", "usage_db=absent", "settings_db=absent", "plan_db=absent", "guests_db=absent", "newsletter_db=absent", "editions_db=absent", "demo_db=absent", expect.stringMatching(/^chat=disabled reason=no_token bin=(found|missing)$/), "sources_channels=disabled", "demo=disabled"]);
    expect(r.ready).toBe(true);
  });

  it("skips smtp when not asked", async () => {
    const r = await checkReadiness(env(), { smtp: false });
    expect(r.lines[3]).toBe("smtp=skipped");
    expect(r.ready).toBe(true);
  });

  it("names the invalid variables, sorted, and is not ready", async () => {
    const r = await checkReadiness(env({ PORTAL_LOGIN_EMAIL: undefined, SMTP_PASS: undefined }), { smtp: true }, { createTransport: okTransport() });
    expect(r.ready).toBe(false);
    expect(r.lines).toContain("config=invalid problems=PORTAL_LOGIN_EMAIL,SMTP_PASS");
    expect(r.lines[3]).toBe("smtp=skipped");
  });

  it("a database newer than the code reports DB_TOO_NEW", async () => {
    mkdirSync(join(root, "data", "portal"), { recursive: true });
    const raw = new Database(join(root, "data", "portal", "portal.db"));
    raw.pragma("user_version = 99");
    raw.close();
    const r = await checkReadiness(env(), { smtp: false });
    expect(r.ready).toBe(false);
    expect(r.lines).toContain("db=DB_TOO_NEW");
  });

  it("db=busy is not ready", async () => {
    const r = await checkReadiness(env(), { smtp: false }, { probePortalDb: coded("SQLITE_BUSY") });
    expect(r.lines).toContain("db=busy");
    expect(r.ready).toBe(false);
  });

  it.each(["MIGRATION_GAP", "MIGRATION_NAME", "MIGRATIONS_MISSING", "SQLITE_CANTOPEN", "MIGRATION_FAILED", "EACCES", "EROFS", "ENOSPC", "ERR_DLOPEN_FAILED", "SQLITE_READONLY_DIRECTORY"])("maps the error code %s", async (code) => {
    const r = await checkReadiness(env(), { smtp: false }, { probePortalDb: coded(code) });
    expect(r.lines).toContain(`db=${code}`);
  });

  it("an error with no code, a lowercase code or an oversize code is db=other", async () => {
    const plain = () => {
      throw new Error("no code");
    };
    expect((await checkReadiness(env(), { smtp: false }, { probePortalDb: plain })).lines).toContain("db=other");
    expect((await checkReadiness(env(), { smtp: false }, { probePortalDb: coded("weird code") })).lines).toContain("db=other");
    expect((await checkReadiness(env(), { smtp: false }, { probePortalDb: coded("eacces") })).lines).toContain("db=other");
    expect((await checkReadiness(env(), { smtp: false }, { probePortalDb: coded(`E${"A".repeat(30)}`) })).lines).toContain("db=other");
  });

  it("never writes: no portal.db and no data/ appear when the database is absent, and an existing file keeps its sha256", async () => {
    const before = listing(root);
    const r = await checkReadiness(env(), { smtp: false });
    expect(r.lines).toContain("db=ok version=0/1");
    expect(listing(root)).toEqual(before);

    openPortalDb(env()).close();
    const path = portalDbPath(env()) as string;
    const sha = () => createHash("sha256").update(readFileSync(path)).digest("hex");
    const shaBefore = sha();
    const filesBefore = listing(root);
    const again = await checkReadiness(env(), { smtp: false });
    expect(again.lines).toContain("db=ok version=1/1");
    expect(sha()).toBe(shaBefore);
    expect(listing(root)).toEqual(filesBefore);
  });

  it("a missing root is db=not_configured", async () => {
    const r = await checkReadiness(env({ AI_DIGEST_ROOT: undefined }), { smtp: false });
    expect(r.lines).toContain("db=not_configured");
  });

  it("smtp failure carries a code and a 3-digit reply, caches for 10 minutes", async () => {
    let n = 0;
    let t = Date.parse("2026-11-13T10:00:00Z");
    const deps: ReadinessDeps = {
      now: () => new Date(t),
      createTransport: () =>
        ({
          verify: async () => {
            n++;
            throw Object.assign(new Error(`535 bad login ${SMTP_PASS}`), { code: "EAUTH", responseCode: 535 });
          },
        }) as unknown as MailTransport,
    };
    const a = await checkReadiness(env(), { smtp: true }, deps);
    expect(a.lines[3]).toBe("smtp=failed code=EAUTH response=535");
    expect(a.ready).toBe(false);
    await checkReadiness(env(), { smtp: true }, deps);
    expect(n).toBe(1);
    t += 10 * 60_000 + 1;
    await checkReadiness(env(), { smtp: true }, deps);
    expect(n).toBe(2);
  });
});

describe("checkReadiness chat line", () => {
  const TOKEN = "tok-never-printed";
  const E2E_DIR = "/tmp/e2e-chat-readiness";
  const bin = { claudeExecutable: "/app/node_modules/claude" };

  it("comes after the engine lines and before sources_channels", async () => {
    seedEngine();
    const r = await checkReadiness(env({ CLAUDE_CODE_OAUTH_TOKEN: TOKEN }), { smtp: false }, bin);
    expect(r.lines.slice(4)).toEqual([expect.stringMatching(/^engine_db=/), expect.stringMatching(/^runs_db=/), "chat_db=absent", "share_db=absent", "usage_db=absent", "settings_db=absent", "plan_db=absent", "guests_db=absent", "newsletter_db=absent", "editions_db=absent", "demo_db=absent", "chat=enabled bin=found", "sources_channels=disabled", "demo=disabled"]);
  });

  it("chat=enabled needs the token and the binary; chat=disabled otherwise, with ready and status unchanged", async () => {
    seedEngine();
    const base = await checkReadiness(env(), { smtp: false }, { claudeExecutable: null });
    expect(base.lines.at(-3)).toBe("chat=disabled reason=no_token bin=missing");
    expect(base.ready).toBe(true);
    expect(base.lines[0]).toBe("ready=yes");
    expect(base.lines[1]).toBe("config=ok");
    const noBinary = await checkReadiness(env({ CLAUDE_CODE_OAUTH_TOKEN: TOKEN }), { smtp: false }, { claudeExecutable: null });
    expect(noBinary.lines.at(-3)).toBe("chat=disabled reason=no_binary bin=missing");
    const noToken = await checkReadiness(env(), { smtp: false }, bin);
    expect(noToken.lines.at(-3)).toBe("chat=disabled reason=no_token bin=found");
    const apiKey = await checkReadiness(env({ CLAUDE_CODE_OAUTH_TOKEN: TOKEN, ANTHROPIC_API_KEY: "sk-x" }), { smtp: false }, bin);
    expect(apiKey.lines.at(-3)).toBe("chat=disabled reason=api_key bin=found");
    const apiKeyNoBin = await checkReadiness(env({ ANTHROPIC_API_KEY: "sk-x" }), { smtp: false }, { claudeExecutable: null });
    expect(apiKeyNoBin.lines.at(-3)).toBe("chat=disabled reason=api_key bin=missing");
  });

  it("chat=fake only under the three E2E conditions", async () => {
    const e2eRoot = `${E2E_DIR}/root`;
    const fake = { AI_DIGEST_CHAT_FAKE: "1", AI_DIGEST_E2E_DIR: E2E_DIR, AI_DIGEST_ROOT: e2eRoot };
    expect((await checkReadiness(env(fake), { smtp: false }, { claudeExecutable: null })).lines.at(-3)).toBe("chat=fake bin=missing");
    const outside = await checkReadiness(env({ ...fake, AI_DIGEST_ROOT: root }), { smtp: false }, { claudeExecutable: null });
    expect(outside.lines.at(-3)).toBe("chat=disabled reason=no_token bin=missing");
  });

  it("a disabled chat never becomes a problem: not_ready stays driven by config, db and smtp only", async () => {
    const r = await checkReadiness(env({ PORTAL_LOGIN_EMAIL: undefined }), { smtp: false }, { claudeExecutable: null });
    expect(r.ready).toBe(false);
    expect(r.lines[1]).toBe("config=invalid problems=PORTAL_LOGIN_EMAIL");
    expect(r.lines.at(-3)).toBe("chat=disabled reason=no_token bin=missing");
    expect(r.lines.slice(0, 4).join("\n")).not.toContain("chat");
  });

  it("never prints the token", async () => {
    const r = await checkReadiness(env({ CLAUDE_CODE_OAUTH_TOKEN: TOKEN }), { smtp: false }, bin);
    expect(r.lines.join("\n")).not.toContain(TOKEN);
  });
});

describe("checkReadiness chat_db and share_db lines", () => {
  const bin = { claudeExecutable: "/app/node_modules/claude" };
  const lines = async (e = env(), deps: ReadinessDeps = bin) => (await checkReadiness(e, { smtp: false }, deps)).lines;

  it("sit right after runs_db: absent while the files do not exist, and the probe creates nothing", async () => {
    seedEngine();
    const l = await lines();
    expect(l.slice(4, 15)).toEqual([expect.stringMatching(/^engine_db=/), expect.stringMatching(/^runs_db=/), "chat_db=absent", "share_db=absent", "usage_db=absent", "settings_db=absent", "plan_db=absent", "guests_db=absent", "newsletter_db=absent", "editions_db=absent", "demo_db=absent"]);
    expect(existsSync(chatDbPath(env())!)).toBe(false);
    expect(existsSync(shareDbPath(env())!)).toBe(false);
  });

  it("reports ok version=<v>/<t> for a real, current chat.db and share.db", async () => {
    seedEngine();
    openDatabase(chatDbPath(env())!, chatMigrationsDir).close();
    openDatabase(shareDbPath(env())!, shareMigrationsDir).close();
    const r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain("chat_db=ok version=1/1");
    expect(r.lines).toContain("share_db=ok version=1/1");
    expect(r.ready).toBe(true);
  });

  it("names a corrupt file by a db word, leaves ready and the first lines unchanged, and never prints the path", async () => {
    seedEngine();
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(chatDbPath(env())!, "not a database at all, just text".repeat(20));
    const r = await checkReadiness(env(), { smtp: false }, bin);
    const line = r.lines.find((x) => x.startsWith("chat_db="));
    expect(line).toMatch(/^chat_db=SQLITE_NOTADB$/);
    expect(r.lines).toContain("share_db=absent");
    expect(r.ready).toBe(true);
    expect(r.lines[0]).toBe("ready=yes");
    expect(r.lines.join("\n")).not.toContain(root);
  });

  it("a newer or older user_version is DB_TOO_NEW / DB_TOO_OLD, never a throw", async () => {
    seedEngine();
    const db = openDatabase(chatDbPath(env())!, chatMigrationsDir);
    db.pragma("user_version = 9");
    db.close();
    const l = await lines();
    expect(l).toContain("chat_db=DB_TOO_NEW");
  });

  it("holds no handle after the probe: the file can be removed and probed again", async () => {
    seedEngine();
    openDatabase(shareDbPath(env())!, shareMigrationsDir).close();
    await lines();
    rmSync(shareDbPath(env())!);
    expect(await lines()).toContain("share_db=absent");
  });

  it("an injected probe that throws becomes its db word", async () => {
    seedEngine();
    const l = await lines(env(), { ...bin, probeChatDb: coded("SQLITE_CORRUPT"), probeShareDb: () => ({ version: 1, target: 1 }) });
    expect(l).toContain("chat_db=SQLITE_CORRUPT");
    expect(l).toContain("share_db=ok version=1/1");
  });
});

describe("checkReadiness usage_db line", () => {
  const bin = { claudeExecutable: "/app/node_modules/claude" };
  const lines = async (deps: ReadinessDeps = bin) => (await checkReadiness(env(), { smtp: false }, deps)).lines;

  it("is absent without a file (nothing created), ok version=<v>/<t> for a current usage.db", async () => {
    seedEngine();
    expect(await lines()).toContain("usage_db=absent");
    expect(existsSync(usageDbPath(env())!)).toBe(false);
    openDatabase(usageDbPath(env())!, usageMigrationsDir).close();
    const r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain("usage_db=ok version=1/1");
    expect(r.ready).toBe(true);
  });

  it("a newer file is DB_TOO_NEW and a corrupt one a db word; neither touches ready", async () => {
    seedEngine();
    const db = openDatabase(usageDbPath(env())!, usageMigrationsDir);
    db.pragma("user_version = 9");
    db.close();
    const r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain("usage_db=DB_TOO_NEW");
    expect(r.ready).toBe(true);
    expect(r.lines[0]).toBe("ready=yes");
    writeFileSync(usageDbPath(env())!, "not a database at all, just text".repeat(20));
    expect((await lines()).find((x) => x.startsWith("usage_db="))).toBe("usage_db=SQLITE_NOTADB");
  });
});

describe("checkReadiness settings_db line and the usage write state (OB-177, OB-187, OB-178)", () => {
  const bin = { claudeExecutable: "/app/node_modules/claude" };
  const lines = async (deps: ReadinessDeps = bin) => (await checkReadiness(env(), { smtp: false }, deps)).lines;
  beforeEach(() => resetUsageWriteFaults());
  afterEach(() => resetUsageWriteFaults());

  it("settings_db is absent without a file (nothing created) and ok version=<v>/<track> for a real settings.db", async () => {
    seedEngine();
    expect(await lines()).toContain("settings_db=absent");
    expect(existsSync(settingsDbPath(env())!)).toBe(false);
    openDatabase(settingsDbPath(env())!, settingsMigrationsDir).close();
    const r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain("settings_db=ok version=1/1");
    expect(r.ready).toBe(true);
  });

  it("the settings_db line comes after usage_db and before chat=", async () => {
    seedEngine();
    const l = await lines();
    const i = l.findIndex((x) => x.startsWith("usage_db="));
    expect(l[i + 1]).toMatch(/^settings_db=/);
    expect(l[i + 7]).toMatch(/^chat=/);
  });

  it("a newer or corrupt settings.db is a db word and an injected probe that throws becomes its word; ready stays", async () => {
    seedEngine();
    const db = openDatabase(settingsDbPath(env())!, settingsMigrationsDir);
    db.pragma("user_version = 9");
    db.close();
    const r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain("settings_db=DB_TOO_NEW");
    expect(r.ready).toBe(true);
    expect(r.lines[0]).toBe("ready=yes");
    const l = await lines({ ...bin, probeSettingsDb: coded("SQLITE_CORRUPT") });
    expect(l).toContain("settings_db=SQLITE_CORRUPT");
    expect(l.join("\n")).not.toContain(root);
  });

  it("an injected settings probe prints the track length it reports", async () => {
    seedEngine();
    expect(await lines({ ...bin, probeSettingsDb: () => ({ version: 1, target: 1 }) })).toContain("settings_db=ok version=1/1");
  });

  it("version=<v>/<track> never repeats the file version (the source has no `version}/${version`)", () => {
    const src = readFileSync(join(__dirname, "readiness.ts"), "utf8");
    expect(src).not.toContain("version}/${version");
  });

  it("three consecutive usage write faults print usage_db=write_fault instead of ok; ready is unchanged", async () => {
    seedEngine();
    openDatabase(usageDbPath(env())!, usageMigrationsDir).close();
    expect(await lines()).toContain("usage_db=ok version=1/1");
    const now = new Date();
    noteUsageWriteFault(now);
    noteUsageWriteFault(now);
    expect(await lines()).toContain("usage_db=ok version=1/1");
    noteUsageWriteFault(now);
    const r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain("usage_db=write_fault");
    expect(r.ready).toBe(true);
    expect(r.lines[0]).toBe("ready=yes");
    noteUsageWriteOk();
    expect(await lines()).toContain("usage_db=ok version=1/1");
  });

  it("write_fault shows even while usage.db is absent (the write failed, the file may be gone)", async () => {
    seedEngine();
    const now = new Date();
    for (let i = 0; i < 3; i++) noteUsageWriteFault(now);
    expect(await lines()).toContain("usage_db=write_fault");
  });
});

describe("checkReadiness sources_channels line", () => {
  const KEY = "AIzaSyFAKE-readiness-key_123";

  it("is the second last line (before demo=): enabled when the key is present and non-empty, disabled otherwise", async () => {
    seedEngine();
    const on = await checkReadiness(env({ YOUTUBE_API_KEY: KEY }), { smtp: false }, { claudeExecutable: null });
    expect(on.lines.at(-2)).toBe("sources_channels=enabled");
    expect(on.lines.at(-3)).toBe("chat=disabled reason=no_token bin=missing");
    for (const value of [undefined, "", "   "]) {
      const off = await checkReadiness(env({ YOUTUBE_API_KEY: value }), { smtp: false }, { claudeExecutable: null });
      expect(off.lines.at(-2)).toBe("sources_channels=disabled");
    }
  });

  it("never changes ready, config or the problem names, in either state", async () => {
    seedEngine();
    const off = await checkReadiness(env(), { smtp: false }, { claudeExecutable: null });
    const on = await checkReadiness(env({ YOUTUBE_API_KEY: KEY }), { smtp: false }, { claudeExecutable: null });
    expect(on.ready).toBe(true);
    expect(off.ready).toBe(true);
    expect(on.lines.slice(0, 4)).toEqual(off.lines.slice(0, 4));
    const bad = await checkReadiness(env({ PORTAL_LOGIN_EMAIL: undefined }), { smtp: false }, { claudeExecutable: null });
    expect(bad.ready).toBe(false);
    expect(bad.lines[1]).toBe("config=invalid problems=PORTAL_LOGIN_EMAIL");
    expect(bad.lines.slice(0, 4).join("\n")).not.toContain("sources_channels");
  });

  it("never prints the key", async () => {
    const r = await checkReadiness(env({ YOUTUBE_API_KEY: KEY }), { smtp: false }, { claudeExecutable: null });
    expect(r.lines.join("\n")).not.toContain(KEY);
  });
});

describe("checkReadiness demo lines (demo-account)", () => {
  const bin = { claudeExecutable: "/app/node_modules/claude" };

  it("demo=disabled without the switch and demo=enabled with PORTAL_DEMO=1, as the very last line", async () => {
    seedEngine();
    const off = await checkReadiness(env(), { smtp: false }, bin);
    const on = await checkReadiness(env({ PORTAL_DEMO: "1" }), { smtp: false }, bin);
    expect(off.lines.at(-1)).toBe("demo=disabled");
    expect(on.lines.at(-1)).toBe("demo=enabled");
    expect(on.lines.at(-2)).toBe("sources_channels=disabled");
    for (const v of ["true", "0", ""]) expect((await checkReadiness(env({ PORTAL_DEMO: v }), { smtp: false }, bin)).lines.at(-1)).toBe("demo=disabled");
  });

  it("demo_db follows editions_db: absent without a file (and creates none), ok version=<v>/<track> with one, DB_TOO_NEW for a newer one; ready stays", async () => {
    seedEngine();
    let r = await checkReadiness(env(), { smtp: false }, bin);
    const i = r.lines.findIndex((x) => x.startsWith("editions_db="));
    expect(r.lines[i + 1]).toBe("demo_db=absent");
    expect(r.lines[i + 2]).toMatch(/^chat=/);
    expect(existsSync(demoDbPath(env())!)).toBe(false);
    mkdirSync(join(demoDbPath(env())!, ".."), { recursive: true });
    const db = openDatabase(demoDbPath(env())!, demoMigrationsDir);
    const track = db.pragma("user_version", { simple: true }) as number;
    db.close();
    r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain(`demo_db=ok version=${track}/${track}`);
    const raw = new Database(demoDbPath(env())!);
    raw.pragma(`user_version = ${track + 3}`);
    raw.close();
    clearReadOnlyHandles();
    r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain("demo_db=DB_TOO_NEW");
    expect(r.ready).toBe(true);
  });

  it("a garbage demo.db is a word, never part of ready, and no path or value leaks", async () => {
    seedEngine();
    mkdirSync(join(demoDbPath(env())!, ".."), { recursive: true });
    writeFileSync(demoDbPath(env())!, "this is not sqlite at all, not even close, sorry");
    const r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.ready).toBe(true);
    const line = r.lines.find((x) => x.startsWith("demo_db="))!;
    expect(line).toMatch(/^demo_db=[A-Za-z_]+$/);
    expect(line).not.toBe("demo_db=absent");
    expect(r.lines.join("\n")).not.toContain(root);
  });
});

describe("checkReadiness no-leak sweep", () => {
  it("never prints a planted value on any branch", async () => {
    const planted = [SMTP_PASS, SMTP_USER, SMTP_HOST, OWNER, PUBLIC, "secret-example", root];
    const all: string[] = [];
    const run = async (e: Record<string, string | undefined>, smtp: boolean, d: ReadinessDeps = {}) => {
      resetReadinessCache();
      all.push(...(await checkReadiness(e, { smtp }, d)).lines);
    };
    await run(env(), true, { createTransport: okTransport() });
    await run(env({ PORTAL_PUBLIC_URL: `http://${SMTP_HOST}/${SMTP_PASS}`, SMTP_PORT: SMTP_PASS, PORTAL_LOGIN_EMAIL: SMTP_PASS }), true);
    for (const code of ["DB_TOO_NEW", "MIGRATION_GAP", "SQLITE_BUSY", "weird", "EACCES"]) await run(env(), false, { probePortalDb: coded(code) });
    await run(env(), true, {
      createTransport: () =>
        ({ verify: async () => { throw Object.assign(new Error(`${SMTP_PASS} ${SMTP_USER} ${SMTP_HOST}`), { code: `E${SMTP_PASS}`, responseCode: SMTP_PASS }); } }) as unknown as MailTransport,
    });
    await run(env(), false);
    const text = all.join("\n");
    expect(text.length).toBeGreaterThan(50);
    for (const p of planted) expect(text.toLowerCase()).not.toContain(p.toLowerCase());
  });
});

describe("checkReadiness M-3 store lines (OB-347, F7)", () => {
  const bin = { claudeExecutable: "/app/node_modules/claude" };
  const lines = async (deps: ReadinessDeps = bin) => (await checkReadiness(env(), { smtp: false }, deps)).lines;
  const stores = [
    ["plan_db", () => planDbPath(env())!, planMigrationsDir, "probePlanDb"],
    ["guests_db", () => guestsDbPath(env())!, guestsMigrationsDir, "probeGuestsDb"],
    ["newsletter_db", () => newsletterDbPath(env())!, newsletterMigrationsDir, "probeNewsletterDb"],
    ["editions_db", () => editionsDbPath(root), editionsMigrationsDir, "probeEditionsDb"],
  ] as const;

  it("the four lines follow settings_db in order and precede chat=", async () => {
    seedEngine();
    const l = await lines();
    const i = l.findIndex((x) => x.startsWith("settings_db="));
    expect(l.slice(i + 1, i + 5)).toEqual(["plan_db=absent", "guests_db=absent", "newsletter_db=absent", "editions_db=absent"]);
    expect(l[i + 5]).toBe("demo_db=absent");
    expect(l[i + 6]).toMatch(/^chat=/);
    for (const [, path] of stores) expect(existsSync(path())).toBe(false);
  });

  it.each(stores)("%s: ok version=<v>/<track> for a real file, DB_TOO_NEW for a newer one, a word for garbage; ready stays", async (name, path, dir) => {
    seedEngine();
    mkdirSync(join(path(), ".."), { recursive: true });
    const db = openDatabase(path(), dir);
    const track = db.pragma("user_version", { simple: true }) as number;
    db.close();
    let r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain(`${name}=ok version=${track}/${track}`);
    expect(r.ready).toBe(true);
    const raw = new Database(path());
    raw.pragma(`user_version = ${track + 3}`);
    raw.close();
    clearReadOnlyHandles();
    r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines).toContain(`${name}=DB_TOO_NEW`);
    expect(r.ready).toBe(true);
    writeFileSync(path(), "not a database at all, just text".repeat(20));
    clearReadOnlyHandles();
    r = await checkReadiness(env(), { smtp: false }, bin);
    expect(r.lines.find((x) => x.startsWith(`${name}=`))).toBe(`${name}=SQLITE_NOTADB`);
    expect(r.lines[0]).toBe("ready=yes");
  });

  it.each(stores)("%s: an injected probe that reports a newer or older version is the words, not ok (F7)", async (name, _p, _d, probe) => {
    seedEngine();
    expect(await lines({ ...bin, [probe]: () => ({ version: 5, target: 2 }) })).toContain(`${name}=DB_TOO_NEW`);
    expect(await lines({ ...bin, [probe]: () => ({ version: 1, target: 2 }) })).toContain(`${name}=DB_TOO_OLD`);
    expect(await lines({ ...bin, [probe]: () => ({ version: 2, target: 2 }) })).toContain(`${name}=ok version=2/2`);
  });

  it("the F7 rule also holds for the older stores' probes", async () => {
    seedEngine();
    expect(await lines({ ...bin, probeSettingsDb: () => ({ version: 9, target: 1 }) })).toContain("settings_db=DB_TOO_NEW");
    expect(await lines({ ...bin, probeChatDb: () => ({ version: 0, target: 1 }) })).toContain("chat_db=DB_TOO_OLD");
  });
});
