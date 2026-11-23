import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { describeDbError } from "../portal/log";
import { closeSettingsDbs, setRecipientsRow } from "../db/settings";
import { effectiveRecipients } from "./recipients";

let root: string;
const NOW = new Date("2026-11-18T10:00:00.000Z");
const MAIL_TO = "login@e.invalid";
const env = (extra: Record<string, string | undefined> = {}) => ({ AI_DIGEST_ROOT: root, MAIL_TO, ...extra });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "settings-recipients-"));
});
afterEach(() => {
  closeSettingsDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("effectiveRecipients", () => {
  it("a stored valid list is the data source", () => {
    setRecipientsRow(env(), "a@x.invalid,b@x.invalid", NOW);
    expect(effectiveRecipients(env())).toEqual({ list: ["a@x.invalid", "b@x.invalid"], source: "data", store: "ok" });
  });

  it("no file falls back to MAIL_TO, store absent, and creates nothing", () => {
    expect(effectiveRecipients(env())).toEqual({ list: [MAIL_TO], source: "env", store: "absent" });
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
  });

  it("a file without the key is absent too", () => {
    setRecipientsRow(env(), "a@x.invalid", NOW);
    const db = new Database(join(root, "data", "settings.db"));
    db.prepare("DELETE FROM settings WHERE key = 'digest_recipients'").run();
    db.close();
    expect(effectiveRecipients(env())).toMatchObject({ source: "env", store: "absent" });
  });

  it("a non-database file is unreadable and falls back", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "settings.db"), "not a database");
    expect(effectiveRecipients(env())).toMatchObject({ list: [MAIL_TO], source: "env", store: "unreadable" });
  });

  it("a newer track is too_new and falls back", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const db = new Database(join(root, "data", "settings.db"));
    db.pragma("user_version = 99");
    db.close();
    expect(effectiveRecipients(env())).toMatchObject({ list: [MAIL_TO], source: "env", store: "too_new" });
  });

  it("a store fault keeps the thrown object as fault; ok, absent and no-root paths carry none", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "settings.db"), "not a database");
    const bad = effectiveRecipients(env());
    expect(bad.store).toBe("unreadable");
    expect(bad.fault).toBeInstanceOf(Error);
    expect(describeDbError(bad.fault)).toMatch(/^\w+ SQLITE_NOTADB$/);
    const newer = (() => {
      rmSync(join(root, "data", "settings.db"));
      const db = new Database(join(root, "data", "settings.db"));
      db.pragma("user_version = 99");
      db.close();
      return effectiveRecipients(env());
    })();
    expect(describeDbError(newer.fault)).toBe("Error DB_TOO_NEW");
    expect(effectiveRecipients({ MAIL_TO })).not.toHaveProperty("fault");
  });

  it("a missing root is no_root, not unreadable, and carries no fault", () => {
    const r = effectiveRecipients({ MAIL_TO });
    expect(r).toMatchObject({ list: [MAIL_TO], source: "env", store: "no_root" });
    expect(r).not.toHaveProperty("fault");
  });

  it("ok and absent carry no fault", () => {
    expect(effectiveRecipients(env())).not.toHaveProperty("fault");
    setRecipientsRow(env(), "a@x.invalid", NOW);
    expect(effectiveRecipients(env())).not.toHaveProperty("fault");
  });

  it("a hand-written invalid stored value is invalid and falls back", () => {
    setRecipientsRow(env(), "a@b@c", NOW);
    expect(effectiveRecipients(env())).toEqual({ list: [MAIL_TO], source: "env", store: "invalid" });
  });

  it("SQLITE_BUSY twice then ok reads three times and uses the list", () => {
    let reads = 0;
    const read = () => {
      if (reads++ < 2) throw Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
      return "a@x.invalid";
    };
    expect(effectiveRecipients(env(), { read })).toMatchObject({ list: ["a@x.invalid"], source: "data", store: "ok" });
    expect(reads).toBe(3);
  });

  it("SQLITE_BUSY three times is unreadable after exactly 3 reads", () => {
    let reads = 0;
    const read = () => {
      reads++;
      throw Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
    };
    expect(effectiveRecipients(env(), { read })).toMatchObject({ source: "env", store: "unreadable" });
    expect(reads).toBe(3);
  });

  it("no MAIL_TO and nothing stored is source none with an empty list", () => {
    expect(effectiveRecipients(env({ MAIL_TO: undefined }))).toEqual({ list: [], source: "none", store: "absent" });
  });

  it("an env with no engine root is no_root, never absent (plan review F2)", () => {
    expect(effectiveRecipients({ MAIL_TO })).toMatchObject({ list: [MAIL_TO], source: "env", store: "no_root" });
  });
});
