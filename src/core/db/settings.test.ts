import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TURN_MAX_MS } from "./chat";
import {
  beginPreview,
  claimTestMailSlot,
  closeSettingsDbs,
  countPreviewsSince,
  deleteRecipientsRow,
  finishPreview,
  insertVersion,
  pruneVersions,
  readPoolRows,
  readRecipientsRow,
  readSettingsState,
  setActive,
  setModelRow,
  setRecipientsRow,
  settleStalePreviews,
  settingsDbPath,
  settingsMigrationsDir,
} from "./settings";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-11-17T10:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "settings-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeSettingsDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("settings.db track", () => {
  it("lives at <engine root>/data/settings.db, and nowhere without a root", () => {
    expect(settingsDbPath({ AI_DIGEST_ROOT: "/r" })).toBe(join("/r", "data", "settings.db"));
    expect(settingsDbPath({ AI_DIGEST_ENGINE_ROOT: "/e", AI_DIGEST_ROOT: "/r" })).toBe(join("/e", "data", "settings.db"));
    expect(settingsDbPath({})).toBeNull();
  });

  it("a reader answers absent and creates nothing", () => {
    expect(readSettingsState(env)).toEqual({ state: "absent" });
    expect(countPreviewsSince(env, T0)).toBe(0);
    expect(settleStalePreviews(env, T0)).toBe(0);
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("migrates a fresh file to user_version 1 with one forward-only file", () => {
    insertVersion(env, "summarise", "x", "h", "save", null, T0);
    const db = new Database(settingsDbPath(env) as string, { readonly: true });
    expect(db.pragma("user_version", { simple: true })).toBe(1);
    db.close();
    expect(readdirSync(settingsMigrationsDir).filter((f) => f.endsWith(".sql"))).toEqual(["0001_settings.sql"]);
  });

  it("a file newer than the track reads too_new, a non-database file reads unreadable", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const p = join(root, "data", "settings.db");
    const raw = new Database(p);
    raw.pragma("user_version = 2");
    raw.close();
    expect(readSettingsState(env)).toMatchObject({ state: "too_new" });
    closeSettingsDbs();
    rmSync(p);
    writeFileSync(p, "not a database at all, just text".repeat(20));
    const st = readSettingsState(env);
    expect(st.state).toBe("unreadable");
    expect((st as { fault?: { code?: unknown } }).fault).toMatchObject({ code: "SQLITE_NOTADB" });
  });
});

describe("state, versions and pointers", () => {
  it("an empty file reads the image defaults", () => {
    insertVersion(env, "summarise", "a", "ha", "save", null, T0);
    const s = readSettingsState(env);
    expect(s).toMatchObject({ state: "ok", modelSource: "image", active: { summarise: "default", "summarise-post": "default" } });
    if (s.state === "ok") expect(s.versions["summarise-post"]).toEqual([]);
  });

  it("setActive and setModelRow are read back; versions come newest first", () => {
    const a = insertVersion(env, "summarise", "a", "ha", "save", null, T0);
    const b = insertVersion(env, "summarise", "b", "hb", "restore", a, at(1000));
    setActive(env, "summarise", b, at(1000));
    setModelRow(env, "claude-opus-5-5", at(1000));
    const s = readSettingsState(env);
    expect(s.state).toBe("ok");
    if (s.state !== "ok") return;
    expect(s.active.summarise).toBe(b);
    expect(s.model).toBe("claude-opus-5-5");
    expect(s.modelSource).toBe("data");
    expect(s.versions.summarise.map((v) => v.id)).toEqual([b, a]);
    expect(s.versions.summarise[0]).toMatchObject({ text: "b", sha256: "hb", origin: "restore", restoredFrom: a });
  });

  it("pruneVersions keeps the newest N and never deletes the active version", () => {
    const ids = Array.from({ length: 6 }, (_, i) => insertVersion(env, "summarise", `t${i}`, `h${i}`, "save", null, at(i)));
    insertVersion(env, "summarise-post", "other", "ho", "save", null, T0);
    setActive(env, "summarise", ids[0], T0); // the oldest is active
    pruneVersions(env, "summarise", 3);
    const s = readSettingsState(env);
    if (s.state !== "ok") throw new Error("not ok");
    expect(s.versions.summarise.map((v) => v.id).sort()).toEqual([ids[0], ids[3], ids[4], ids[5]].sort());
    expect(s.versions["summarise-post"]).toHaveLength(1);
  });
});

describe("previews", () => {
  it("counts rows started since the day start, any status", () => {
    insertVersion(env, "summarise", "a", "ha", "save", null, T0);
    const p1 = beginPreview(env, { kind: "summarise", model: "m", promptSha256: "h" }, at(0));
    finishPreview(env, p1, "done", at(1));
    beginPreview(env, { kind: "summarise", model: "m", promptSha256: "h" }, at(5000));
    expect(countPreviewsSince(env, at(0))).toBe(2);
    expect(countPreviewsSince(env, at(1000))).toBe(1);
  });

  it("settles only running rows older than the turn limit plus grace to interrupted", () => {
    const old = beginPreview(env, { kind: "summarise", model: "m", promptSha256: "h" }, T0);
    const fresh = beginPreview(env, { kind: "summarise", model: "m", promptSha256: "h" }, at(TURN_MAX_MS));
    const now = at(TURN_MAX_MS + 70_000);
    expect(settleStalePreviews(env, now)).toBe(1);
    const db = new Database(settingsDbPath(env) as string, { readonly: true });
    const status = (id: number) => (db.prepare("SELECT status FROM previews WHERE id = ?").get(id) as { status: string }).status;
    expect(status(old)).toBe("interrupted");
    expect(status(fresh)).toBe("running");
    db.close();
  });

  it("previews hold no text columns", () => {
    insertVersion(env, "summarise", "a", "ha", "save", null, T0);
    const db = new Database(settingsDbPath(env) as string, { readonly: true });
    const cols = (db.prepare("PRAGMA table_info(previews)").all() as { name: string }[]).map((c) => c.name);
    db.close();
    expect(cols).toEqual(["id", "kind", "model", "prompt_sha256", "status", "started_at", "ended_at"]);
  });
});

describe("recipients row", () => {
  it("an absent file reads undefined and creates nothing; delete on an absent file creates nothing", () => {
    expect(readRecipientsRow(env)).toBeUndefined();
    deleteRecipientsRow(env);
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
  });

  it("is written, read back, replaced and deleted without touching the other keys", () => {
    setModelRow(env, "claude-opus-5-5", T0);
    setRecipientsRow(env, "a@x.invalid", T0);
    expect(readRecipientsRow(env)).toBe("a@x.invalid");
    setRecipientsRow(env, "a@x.invalid,b@x.invalid", at(1000));
    expect(readRecipientsRow(env)).toBe("a@x.invalid,b@x.invalid");
    deleteRecipientsRow(env);
    expect(readRecipientsRow(env)).toBeUndefined();
    expect(readSettingsState(env)).toMatchObject({ state: "ok", model: "claude-opus-5-5" });
  });

  it("a non-database file throws, like the pool rows (fail closed)", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "settings.db"), "not a database");
    expect(() => readRecipientsRow(env)).toThrow();
  });

  it("rollback proof: recipients and test-mail rows leave state and pool reads as without them", () => {
    insertVersion(env, "summarise", "a", "ha", "save", null, T0);
    const before = readSettingsState(env);
    const poolBefore = readPoolRows(env);
    setRecipientsRow(env, "a@x.invalid", T0);
    const db = new Database(join(root, "data", "settings.db"));
    db.prepare("INSERT INTO settings (key, value, updated_at) VALUES ('test_mail_day', '2026-11-18:2', 'x')").run();
    db.close();
    expect(readSettingsState(env)).toEqual(before);
    expect(readPoolRows(env)).toEqual(poolBefore);
  });
});

describe("claimTestMailSlot", () => {
  const day = "2026-11-18";
  const claims = (n: number, d = day, cap = 5) => Array.from({ length: n }, () => claimTestMailSlot(env, d, cap, T0));

  it("allows `cap` claims on one day and refuses the next", () => {
    expect(claims(5)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(claimTestMailSlot(env, day, 5, T0)).toBe("cap");
    expect(claimTestMailSlot(env, day, 5, T0)).toBe("cap");
  });

  it("a new Warsaw day resets the count", () => {
    claims(5);
    expect(claimTestMailSlot(env, day, 5, T0)).toBe("cap");
    expect(claimTestMailSlot(env, "2026-11-19", 5, T0)).toBe("ok");
    expect(claims(4, "2026-11-19")).toEqual(["ok", "ok", "ok", "ok"]);
    expect(claimTestMailSlot(env, "2026-11-19", 5, T0)).toBe("cap");
  });

  it("stores `<day> <count>` under test_mail_day", () => {
    claims(2);
    const db = new Database(join(root, "data", "settings.db"));
    const row = db.prepare("SELECT value FROM settings WHERE key = 'test_mail_day'").get() as { value: string };
    db.close();
    expect(row.value).toBe(`${day} 2`);
  });

  it("a malformed stored value counts as a new day", () => {
    claims(1);
    const db = new Database(join(root, "data", "settings.db"));
    db.prepare("UPDATE settings SET value = 'garbage' WHERE key = 'test_mail_day'").run();
    db.close();
    closeSettingsDbs();
    expect(claims(5)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
    expect(claimTestMailSlot(env, day, 5, T0)).toBe("cap");
  });
});
