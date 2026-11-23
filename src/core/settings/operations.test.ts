import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeSettingsDbs, readSettingsState, settingsDbPath } from "../db/settings";
import { imagePrompt } from "./defaults";
import { readRecipientsRow } from "../db/settings";
import { HISTORY_CAP, MAX_PROMPT_CHARS, resetPromptToDefault, resetRecipients, restorePromptVersion, savePromptVersion, setModel, setRecipients } from "./operations";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-11-17T10:00:00.000Z");
const at = (n: number) => new Date(T0.getTime() + n * 1000);
const dbFile = () => join(root, "data", "settings.db");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "settings-ops-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeSettingsDbs();
  rmSync(root, { recursive: true, force: true });
});

function ok() {
  const s = readSettingsState(env);
  if (s.state !== "ok") throw new Error(`state ${s.state}`);
  return s;
}

describe("savePromptVersion", () => {
  it("stores a version, makes it active and hashes its UTF-8 bytes", () => {
    expect(savePromptVersion(env, "summarise", "Nowy prompt ąę", at(0))).toEqual({ result: "ok" });
    const s = ok();
    expect(s.versions.summarise).toHaveLength(1);
    expect(s.active.summarise).toBe(s.versions.summarise[0].id);
    expect(s.versions.summarise[0]).toMatchObject({ text: "Nowy prompt ąę", origin: "save", restoredFrom: null });
    expect(s.versions.summarise[0].sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(s.active["summarise-post"]).toBe("default");
  });

  it("a text equal to the active text is unchanged and writes nothing", () => {
    savePromptVersion(env, "summarise", "A", at(0));
    expect(savePromptVersion(env, "summarise", "A", at(1))).toEqual({ result: "refused", reason: "unchanged" });
    expect(ok().versions.summarise).toHaveLength(1);
  });

  it("a text equal to the image default while the default is active is unchanged and creates no file", () => {
    expect(savePromptVersion(env, "summarise", imagePrompt("summarise").text, at(0))).toEqual({ result: "refused", reason: "unchanged" });
    expect(existsSync(dbFile())).toBe(false);
  });

  it("refuses empty, too long and NUL before creating the file", () => {
    expect(savePromptVersion(env, "summarise", "   \n", at(0))).toEqual({ result: "refused", reason: "empty" });
    expect(savePromptVersion(env, "summarise", "x".repeat(MAX_PROMPT_CHARS + 1), at(0))).toEqual({ result: "refused", reason: "too_long" });
    expect(savePromptVersion(env, "summarise", "a\0b", at(0))).toEqual({ result: "refused", reason: "nul" });
    expect(existsSync(dbFile())).toBe(false);
    expect(savePromptVersion(env, "summarise", "x".repeat(MAX_PROMPT_CHARS), at(0))).toEqual({ result: "ok" });
  });

  it("keeps the newest 20 after 21 saves and the active one", () => {
    for (let i = 0; i < HISTORY_CAP + 1; i++) savePromptVersion(env, "summarise", `v${i}`, at(i));
    const s = ok();
    expect(s.versions.summarise).toHaveLength(HISTORY_CAP);
    expect(s.versions.summarise.some((v) => v.text === "v0")).toBe(false);
    expect(s.versions.summarise[0].text).toBe(`v${HISTORY_CAP}`);
    expect(s.active.summarise).toBe(s.versions.summarise[0].id);
  });

  it("a saved version whose text equals the image file has the loadPrompt hash", () => {
    savePromptVersion(env, "summarise", "other", at(0));
    savePromptVersion(env, "summarise", imagePrompt("summarise").text, at(2));
    const s = ok();
    expect(s.versions.summarise[0].sha256).toBe(imagePrompt("summarise").sha256);
  });
});

describe("restore, default, model", () => {
  it("restore copies the old text forward as a new active version", () => {
    savePromptVersion(env, "summarise", "one", at(0));
    savePromptVersion(env, "summarise", "two", at(1));
    const first = ok().versions.summarise[1];
    expect(restorePromptVersion(env, "summarise", first.id, at(2))).toEqual({ result: "ok" });
    const s = ok();
    expect(s.versions.summarise).toHaveLength(3);
    expect(s.versions.summarise[0]).toMatchObject({ text: "one", origin: "restore", restoredFrom: first.id });
    expect(s.active.summarise).toBe(s.versions.summarise[0].id);
  });

  it("restore of an unknown id, or of another kind's version, is not_found", () => {
    savePromptVersion(env, "summarise-post", "p", at(0));
    const other = ok().versions["summarise-post"][0].id;
    expect(restorePromptVersion(env, "summarise", 999, at(1))).toEqual({ result: "refused", reason: "not_found" });
    expect(restorePromptVersion(env, "summarise", other, at(1))).toEqual({ result: "refused", reason: "not_found" });
  });

  it("default points at the image text and keeps the versions", () => {
    savePromptVersion(env, "summarise", "one", at(0));
    expect(resetPromptToDefault(env, "summarise", at(1))).toEqual({ result: "ok" });
    const s = ok();
    expect(s.active.summarise).toBe("default");
    expect(s.versions.summarise).toHaveLength(1);
  });

  it("setModel stores a listed id and refuses an unknown one without writing", () => {
    expect(setModel(env, "gpt-5", at(0))).toEqual({ result: "refused", reason: "unknown_model" });
    expect(existsSync(dbFile())).toBe(false);
    expect(setModel(env, "claude-opus-5-5", at(1))).toEqual({ result: "ok" });
    expect(ok()).toMatchObject({ model: "claude-opus-5-5", modelSource: "data" });
  });
});

describe("faults", () => {
  it("a corrupt store fails with its own name and code, not an invented one", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(dbFile(), "this is not sqlite at all, just text padding.....");
    expect(setModel(env, "claude-opus-5-5", at(0))).toEqual({ result: "failed", cause: "SqliteError SQLITE_NOTADB" });
    expect(savePromptVersion(env, "summarise", "x", at(0))).toEqual({ result: "failed", cause: "SqliteError SQLITE_NOTADB" });
  });

  it("a store newer than the track fails every write with DB_TOO_NEW and changes nothing", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(dbFile());
    raw.pragma("user_version = 2");
    raw.close();
    const failed = { result: "failed", cause: expect.stringContaining("DB_TOO_NEW") };
    expect(savePromptVersion(env, "summarise", "x", at(0))).toMatchObject(failed);
    expect(setModel(env, "claude-opus-5-5", at(0))).toMatchObject(failed);
    expect(resetPromptToDefault(env, "summarise", at(0))).toMatchObject(failed);
    expect(restorePromptVersion(env, "summarise", 1, at(0))).toMatchObject(failed);
    expect(readSettingsState(env)).toMatchObject({ state: "too_new" });
  });

  it("a write with no engine root configured fails, it does not throw", () => {
    expect(settingsDbPath({})).toBeNull();
    expect(savePromptVersion({}, "summarise", "x", at(0))).toMatchObject({ result: "failed" });
  });
});

describe("setRecipients and resetRecipients", () => {
  it("normalises, stores the comma-joined list and reads it back", () => {
    expect(setRecipients(env, "A@x.invalid; b@x.invalid", at(0))).toEqual({ result: "ok" });
    expect(readRecipientsRow(env)).toBe("a@x.invalid,b@x.invalid");
  });

  it("refusals create no settings.db and name the reason; invalid addresses ride on the result", () => {
    expect(setRecipients(env, "  ", at(0))).toEqual({ result: "refused", reason: "empty" });
    expect(setRecipients(env, "ok@x.invalid, nope", at(0))).toEqual({ result: "refused", reason: "invalid", invalid: ["nope"] });
    expect(setRecipients(env, Array.from({ length: 11 }, (_, i) => `u${i}@x.invalid`).join(","), at(0))).toEqual({ result: "refused", reason: "too_many" });
    expect(setRecipients(env, "a@x.invalid\r\nBcc: e@x.invalid", at(0))).toMatchObject({ result: "refused", reason: "invalid" });
    expect(existsSync(dbFile())).toBe(false);
  });

  it("an identical list is unchanged", () => {
    setRecipients(env, "a@x.invalid", at(0));
    expect(setRecipients(env, "A@X.invalid", at(1))).toEqual({ result: "refused", reason: "unchanged" });
  });

  it("a newer store is failed, never written", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const db = new Database(dbFile());
    db.pragma("user_version = 99");
    db.close();
    expect(setRecipients(env, "a@x.invalid", at(0))).toMatchObject({ result: "failed" });
  });

  it("reset deletes the key, is idempotent and creates no file when absent", () => {
    expect(resetRecipients(env)).toEqual({ result: "ok" });
    expect(existsSync(dbFile())).toBe(false);
    setRecipients(env, "a@x.invalid", at(1));
    expect(resetRecipients(env)).toEqual({ result: "ok" });
    expect(readRecipientsRow(env)).toBeUndefined();
    expect(resetRecipients(env)).toEqual({ result: "ok" });
  });
});

describe("prompt save is one transaction (filters-prompts-model follow-up 11)", () => {
  it("a fault in the prune leaves neither the new version nor the new active pointer", () => {
    for (let i = 0; i < HISTORY_CAP; i++) savePromptVersion(env, "summarise", `v${i}`, at(i));
    const before = ok();
    expect(before.versions.summarise).toHaveLength(HISTORY_CAP);
    const raw = new Database(dbFile());
    raw.exec("CREATE TRIGGER no_prune BEFORE DELETE ON prompt_versions BEGIN SELECT RAISE(ABORT, 'prune fault'); END");
    raw.close();
    expect(savePromptVersion(env, "summarise", "one too many", at(100)).result).toBe("failed");
    const after = ok();
    expect(after.versions.summarise).toHaveLength(HISTORY_CAP);
    expect(after.active.summarise).toBe(before.active.summarise);
  });
});
