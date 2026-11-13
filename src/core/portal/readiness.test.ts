import Database from "better-sqlite3";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "../db/open";
import { openPortalDb } from "../db/portal-auth";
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
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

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
const fakeDb = (version: number, execThrows?: unknown): Db =>
  ({
    pragma: () => version,
    exec: (sql: string) => {
      if (execThrows && /BEGIN/.test(sql)) throw execThrows;
    },
    close: () => undefined,
  }) as unknown as Db;

describe("checkReadiness", () => {
  it("is ready with a good config, a current database and a working smtp", async () => {
    const r = await checkReadiness(env(), { smtp: true }, { createTransport: okTransport() });
    expect(r.lines).toEqual(["ready=yes", "config=ok", "db=ok version=1/1", "smtp=ok"]);
    expect(r.ready).toBe(true);
  });

  it("skips smtp when not asked", async () => {
    const r = await checkReadiness(env(), { smtp: false });
    expect(r.lines.at(-1)).toBe("smtp=skipped");
    expect(r.ready).toBe(true);
  });

  it("names the invalid variables, sorted, and is not ready", async () => {
    const r = await checkReadiness(env({ PORTAL_LOGIN_EMAIL: undefined, SMTP_PASS: undefined }), { smtp: true }, { createTransport: okTransport() });
    expect(r.ready).toBe(false);
    expect(r.lines).toContain("config=invalid problems=PORTAL_LOGIN_EMAIL,SMTP_PASS");
    expect(r.lines.at(-1)).toBe("smtp=skipped");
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
    const busy = Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
    const r = await checkReadiness(env(), { smtp: false }, { openPortalDb: () => fakeDb(1, busy), migrationCount: () => 1 });
    expect(r.lines).toContain("db=busy");
    expect(r.ready).toBe(false);
  });

  it.each(["MIGRATION_GAP", "MIGRATION_NAME", "MIGRATIONS_MISSING", "SQLITE_CANTOPEN"])("maps the error code %s", async (code) => {
    const r = await checkReadiness(env(), { smtp: false }, { openPortalDb: coded(code) });
    expect(r.lines).toContain(`db=${code}`);
  });

  it("an unknown error is db=other; a version off the code is version_mismatch", async () => {
    expect((await checkReadiness(env(), { smtp: false }, { openPortalDb: coded("weird code") })).lines).toContain("db=other");
    const r = await checkReadiness(env(), { smtp: false }, { openPortalDb: () => fakeDb(3), migrationCount: () => 1 });
    expect(r.lines).toContain("db=version_mismatch");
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
    expect(a.lines.at(-1)).toBe("smtp=failed code=EAUTH response=535");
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
    for (const code of ["DB_TOO_NEW", "MIGRATION_GAP", "SQLITE_BUSY", "weird"]) await run(env(), false, { openPortalDb: coded(code) });
    await run(env(), true, {
      createTransport: () =>
        ({ verify: async () => { throw Object.assign(new Error(`${SMTP_PASS} ${SMTP_USER} ${SMTP_HOST}`), { code: `E${SMTP_PASS}`, responseCode: SMTP_PASS }); } }) as unknown as MailTransport,
    });
    await run(env(), false, { openPortalDb: () => openPortalDb(env()) });
    const text = all.join("\n");
    expect(text.length).toBeGreaterThan(50);
    for (const p of planted) expect(text.toLowerCase()).not.toContain(p.toLowerCase());
  });
});
