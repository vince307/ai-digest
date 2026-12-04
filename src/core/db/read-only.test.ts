import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { engineMigrationsDir, migrationCount, openDatabase, type Db } from "./open";
import { resetPortalLog } from "../portal/log";
import { clearReadOnlyHandles, openReadOnly, readOnlyHandle, withReadPass } from "./read-only";
import { closeEditionsDbs, editionsDbPath, editionsMigrationsDir, withEditionsRead } from "./editions";
import { closeDemoDbs, demoDbPath, demoMigrationsDir, withDemoRead } from "./demo";
import { closeGuestsDbs, guestsDbPath, guestsMigrationsDir, withGuestsRead } from "./guests";
import { closeNewsletterDbs, newsletterDbPath, newsletterMigrationsDir, withNewsletterRead } from "./newsletter";
import { closePlanDbs, planDbPath, planMigrationsDir, withPlanRead } from "./plan";

let dir: string;
let path: string;
const dirOf = () => engineMigrationsDir;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "readonly-"));
  path = join(dir, "data", "ai-digest.db");
  clearReadOnlyHandles();
});
afterEach(() => {
  clearReadOnlyHandles();
  rmSync(dir, { recursive: true, force: true });
});

const setVersion = (v: number) => {
  const raw = new Database(path);
  raw.pragma(`user_version = ${v}`);
  raw.close();
};

describe("openReadOnly", () => {
  it("a missing file is unavailable SQLITE_CANTOPEN and nothing is created", () => {
    const r = openReadOnly(path, dirOf());
    expect(r).toEqual({ ok: false, state: "unavailable", code: "SQLITE_CANTOPEN" });
    expect(existsSync(path)).toBe(false);
    expect(existsSync(join(dir, "data"))).toBe(false);
  });

  it("a missing file in an existing directory is unavailable and the file is not created", () => {
    mkdirSync(join(dir, "data"));
    expect(openReadOnly(path, dirOf())).toMatchObject({ ok: false, state: "unavailable", code: "SQLITE_CANTOPEN" });
    expect(existsSync(path)).toBe(false);
  });

  it("opens an engine db at the current version and refuses a write", () => {
    openDatabase(path).close();
    const r = openReadOnly(path, dirOf());
    if (!r.ok) throw new Error("not ok");
    expect(() => r.db.prepare("INSERT INTO source_health (source, kind, last_checked_at) VALUES ('x','blog','t')").run()).toThrow(
      expect.objectContaining({ code: "SQLITE_READONLY" }),
    );
    r.db.close();
  });

  it("a newer file is DB_TOO_NEW and an older one DB_TOO_OLD", () => {
    openDatabase(path).close();
    setVersion(migrationCount(dirOf()) + 1);
    expect(openReadOnly(path, dirOf())).toEqual({ ok: false, state: "unavailable", code: "DB_TOO_NEW" });
    setVersion(migrationCount(dirOf()) - 1);
    expect(openReadOnly(path, dirOf())).toEqual({ ok: false, state: "unavailable", code: "DB_TOO_OLD" });
  });

  it("is refused during the production build", () => {
    openDatabase(path).close();
    const r = openReadOnly(path, dirOf(), { env: { NEXT_PHASE: "phase-production-build" } });
    expect(r.ok).toBe(false);
  });
});

describe("readOnlyHandle and withReadPass", () => {
  it("caches one handle per path", () => {
    openDatabase(path).close();
    let opens = 0;
    const open = (p: string): Db => {
      opens++;
      return new Database(p, { readonly: true, fileMustExist: true });
    };
    expect(readOnlyHandle(path, dirOf(), { open }).ok).toBe(true);
    expect(readOnlyHandle(path, dirOf(), { open }).ok).toBe(true);
    expect(opens).toBe(1);
  });

  it("a busy open is busy and never cached: the next call retries", () => {
    openDatabase(path).close();
    let calls = 0;
    const open = (p: string): Db => {
      calls++;
      if (calls === 1) throw Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
      return new Database(p, { readonly: true, fileMustExist: true });
    };
    expect(readOnlyHandle(path, dirOf(), { open })).toEqual({ ok: false, state: "busy", code: "SQLITE_BUSY" });
    expect(readOnlyHandle(path, dirOf(), { open }).ok).toBe(true);
    expect(calls).toBe(2);
  });

  it("a cached handle whose file changes version is unavailable and dropped", () => {
    openDatabase(path).close();
    const h = readOnlyHandle(path, dirOf());
    if (!h.ok) throw new Error("not ok");
    expect(withReadPass(h, (db) => db.pragma("user_version", { simple: true }))).toMatchObject({ ok: true });
    setVersion(migrationCount(dirOf()) + 1);
    expect(withReadPass(h, () => 1)).toEqual({ ok: false, state: "unavailable", code: "DB_TOO_NEW" });
    setVersion(migrationCount(dirOf()));
    const again = readOnlyHandle(path, dirOf());
    expect(again.ok).toBe(true);
    if (again.ok) expect(again.db).not.toBe(h.db);
  });

  it("an uncoded error (a bug) is logged and rethrown, and the same handle answers the next pass", () => {
    openDatabase(path).close();
    const h = readOnlyHandle(path, dirOf());
    if (!h.ok) throw new Error("not ok");
    const lines: string[] = [];
    resetPortalLog();
    expect(() =>
      withReadPass(
        h,
        () => {
          throw new TypeError("secret detail");
        },
        { log: { logError: (l) => void lines.push(l) } },
      ),
    ).toThrow(TypeError);
    expect(lines).toEqual(["portal: engine_db=error | TypeError"]);
    expect(withReadPass(h, (db) => db.pragma("user_version", { simple: true }))).toMatchObject({ ok: true });
    const again = readOnlyHandle(path, dirOf());
    if (again.ok) expect(again.db).toBe(h.db);
  });

  it("coded errors still classify: SQLITE_BUSY is busy, ENOENT is unavailable", () => {
    openDatabase(path).close();
    const h = readOnlyHandle(path, dirOf());
    if (!h.ok) throw new Error("not ok");
    const busy = Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
    expect(withReadPass(h, () => { throw busy; })).toEqual({ ok: false, state: "busy", code: "SQLITE_BUSY" });
    const enoent = Object.assign(new Error("gone"), { code: "ENOENT" });
    expect(withReadPass(h, () => { throw enoent; })).toEqual({ ok: false, state: "unavailable", code: "ENOENT" });
  });
});

describe("the store head of an unclassified read fault (OB-352)", () => {
  const env = () => ({ AI_DIGEST_ROOT: dir });
  const bug = () => {
    throw new TypeError("secret detail");
  };
  const captured = (run: () => void): string[] => {
    const lines: string[] = [];
    const spy = vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => void lines.push(a.join(" ")));
    resetPortalLog();
    try {
      expect(run).toThrow(TypeError);
    } finally {
      spy.mockRestore();
    }
    return lines;
  };
  afterEach(() => {
    closePlanDbs();
    closeDemoDbs();
    closeGuestsDbs();
    closeNewsletterDbs();
    closeEditionsDbs();
  });

  it.each([
    ["plan_db", (e: Record<string, string>) => planDbPath(e)!, planMigrationsDir, (e: Record<string, string>) => withPlanRead(e, bug)],
    ["guests_db", (e: Record<string, string>) => guestsDbPath(e)!, guestsMigrationsDir, (e: Record<string, string>) => withGuestsRead(e, bug)],
    ["demo_db", (e: Record<string, string>) => demoDbPath(e)!, demoMigrationsDir, (e: Record<string, string>) => withDemoRead(e, bug)],
    ["newsletter_db", (e: Record<string, string>) => newsletterDbPath(e)!, newsletterMigrationsDir, (e: Record<string, string>) => withNewsletterRead(e, bug)],
    ["editions_db", () => editionsDbPath(dir), editionsMigrationsDir, (e: Record<string, string>) => withEditionsRead(e, bug)],
  ])("%s logs its own head", (head, pathOf, migrations, run) => {
    const file = pathOf(env());
    mkdirSync(join(file, ".."), { recursive: true });
    openDatabase(file, migrations).close();
    expect(captured(() => void run(env()))).toEqual([`portal: ${head}=error | TypeError`]);
  });

  it("an engine-store pass still logs engine_db=error and an explicit head wins", () => {
    openDatabase(path).close();
    const h = readOnlyHandle(path, dirOf());
    if (!h.ok) throw new Error("not ok");
    expect(captured(() => void withReadPass(h, bug))).toEqual(["portal: engine_db=error | TypeError"]);
    resetPortalLog();
    expect(captured(() => void withReadPass(h, bug, { head: "plan_db=error" }))).toEqual(["portal: plan_db=error | TypeError"]);
  });
});
