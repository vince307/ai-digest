import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../db/open";
import { openPortalDb, portalDbPath } from "../db/portal-auth";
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
    expect(r.lines).toHaveLength(6);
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
    expect(r.lines.slice(4)).toEqual(["engine_db=other", "runs_db=other"]);
    expect(r.ready).toBe(true);
    expect(r.lines.join("\n")).not.toContain(SMTP_PASS);
  });

  it("no engine root is not_configured on both lines", async () => {
    const r = await checkReadiness(env({ AI_DIGEST_ROOT: undefined }), { smtp: false });
    expect(r.lines.slice(4)).toEqual(["engine_db=not_configured", "runs_db=not_configured"]);
  });

  it("ready stays yes while engine_db is not ok", async () => {
    const bad = () => {
      throw Object.assign(new Error("x"), { code: "SQLITE_CORRUPT" });
    };
    const r = await checkReadiness(env(), { smtp: false }, { probeEngineDb: bad, probeRunsDb: bad });
    expect(r.lines.slice(4)).toEqual(["engine_db=SQLITE_CORRUPT", "runs_db=SQLITE_CORRUPT"]);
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
    const r = await checkReadiness(env(), { smtp: true }, { createTransport: okTransport() });
    expect(r.lines).toEqual(["ready=yes", "config=ok", "db=ok version=0/1", "smtp=ok", expect.stringMatching(/^engine_db=ok version=(\d+)\/\1$/), expect.stringMatching(/^runs_db=ok version=(\d+)\/\1$/)]);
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
