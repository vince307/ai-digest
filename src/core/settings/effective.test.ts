import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { closeSettingsDbs, setModelRow, type SettingsState } from "../db/settings";
import { SUMMARY_MODEL } from "../summarise/agent";
import { loadPrompt, POST_PROMPT_PATH, PROMPT_PATH } from "../summarise/input";
import { imagePrompt } from "./defaults";
import { effectiveSummariseConfig } from "./effective";
import { resetPromptToDefault, restorePromptVersion, savePromptVersion, setModel } from "./operations";

let root: string;
let env: Record<string, string | undefined>;
const NOW = new Date("2026-11-17T10:00:00.000Z");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "settings-effective-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeSettingsDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("effectiveSummariseConfig", () => {
  it("with no settings.db returns the image files, the image model and creates nothing", () => {
    const c = effectiveSummariseConfig(env);
    expect(c.store).toBe("absent");
    expect(c.model).toBe(SUMMARY_MODEL);
    expect(c.modelSource).toBe("image");
    expect(c.prompt).toEqual({ ...loadPrompt(PROMPT_PATH), source: "image" });
    expect(c.postPrompt).toEqual({ ...loadPrompt(POST_PROMPT_PATH), source: "image" });
    expect(() => rmSync(join(root, "data"), { recursive: false })).toThrow(); // data/ was never created
  });

  it("the data prompt is used when its version is active", () => {
    savePromptVersion(env, "summarise", "Mój prompt wideo", NOW);
    const c = effectiveSummariseConfig(env);
    expect(c.store).toBe("ok");
    expect(c.prompt.source).toBe("data");
    expect(c.prompt.text).toBe("Mój prompt wideo");
    expect(c.prompt.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(c.postPrompt.source).toBe("image");
  });

  it("the post prompt follows its own pointer, and a reset returns to the image text", () => {
    savePromptVersion(env, "summarise-post", "Prompt wpisu", NOW);
    expect(effectiveSummariseConfig(env).postPrompt).toMatchObject({ source: "data", text: "Prompt wpisu" });
    resetPromptToDefault(env, "summarise-post", NOW);
    expect(effectiveSummariseConfig(env).postPrompt).toEqual({ ...imagePrompt("summarise-post"), source: "image" });
  });

  it("a restore makes the older text active again", () => {
    savePromptVersion(env, "summarise", "v1", NOW);
    savePromptVersion(env, "summarise", "v2", NOW);
    restorePromptVersion(env, "summarise", 1, NOW);
    expect(effectiveSummariseConfig(env).prompt.text).toBe("v1");
  });

  it("a stored model on the list is used", () => {
    setModel(env, "claude-opus-5-5", NOW);
    expect(effectiveSummariseConfig(env)).toMatchObject({ model: "claude-opus-5-5", modelSource: "data", store: "ok" });
  });

  it("a stored model off the list falls back to the image model", () => {
    setModel(env, "claude-opus-5-5", NOW);
    setModelRow(env, "claude-bogus-9", NOW);
    expect(effectiveSummariseConfig(env)).toMatchObject({ model: SUMMARY_MODEL, modelSource: "image" });
  });

  it("a store newer than the code falls back to every image default, never throws", () => {
    savePromptVersion(env, "summarise", "v1", NOW);
    closeSettingsDbs();
    const raw = new Database(join(root, "data", "settings.db"));
    raw.pragma("user_version = 2");
    raw.close();
    const c = effectiveSummariseConfig(env);
    expect(c.store).toBe("too_new");
    expect(c.prompt.source).toBe("image");
    expect(c.model).toBe(SUMMARY_MODEL);
  });

  it("a file that is not a database falls back with store unreadable", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "settings.db"), "this is not sqlite at all, just text padding.....");
    const c = effectiveSummariseConfig(env);
    expect(c.store).toBe("unreadable");
    expect(c.prompt.source).toBe("image");
    expect(c.postPrompt.source).toBe("image");
  });

  it("no engine root configured is absent", () => {
    expect(effectiveSummariseConfig({}).store).toBe("absent");
  });
});

describe("effectiveSummariseConfig BUSY retry", () => {
  const busy = (): SettingsState => ({ state: "unreadable", fault: Object.assign(new Error("b"), { code: "SQLITE_BUSY" }) });
  const okState = (): SettingsState => ({
    state: "ok",
    model: SUMMARY_MODEL,
    modelSource: "image",
    active: { summarise: 1, "summarise-post": "default" },
    versions: {
      summarise: [{ id: 1, kind: "summarise", text: "Z retry", sha256: "a".repeat(64), origin: "save", restoredFrom: null, createdAt: "x" }],
      "summarise-post": [],
    },
  });
  const run = (states: SettingsState[]) => {
    let reads = 0;
    const c = effectiveSummariseConfig(env, { read: () => states[Math.min(reads++, states.length - 1)]! });
    return { c, reads };
  };
  it("BUSY, BUSY, ok reads three times and uses the stored prompt", () => {
    const { c, reads } = run([busy(), busy(), okState()]);
    expect(reads).toBe(3);
    expect(c.store).toBe("ok");
    expect(c.prompt.text).toBe("Z retry");
  });
  it("BUSY three times gives unreadable after exactly 3 reads", () => {
    const { c, reads } = run([busy()]);
    expect(reads).toBe(3);
    expect(c.store).toBe("unreadable");
  });
  it("the store's own fault is carried on too_new and unreadable, never on ok", () => {
    const corrupt: SettingsState = { state: "unreadable", fault: Object.assign(new Error("c"), { code: "SQLITE_CORRUPT" }) };
    expect(run([corrupt]).c.fault).toBe((corrupt as { fault: unknown }).fault);
    const newer = { state: "too_new", fault: new Error("t") } as const;
    expect(run([newer]).c.fault).toBe(newer.fault);
    expect(run([okState()]).c).not.toHaveProperty("fault");
    // BUSY exhausted: the last BUSY object is the fault
    expect(run([busy()]).c.fault).toBeDefined();
  });
  it("counts the BUSY re-reads actually done", () => {
    expect(run([busy(), okState()]).c.retries).toBe(1);
    expect(run([busy()]).c.retries).toBe(2);
    expect(run([okState()]).c.retries).toBe(0);
  });
  it("CORRUPT and too_new read once", () => {
    const corrupt: SettingsState = { state: "unreadable", fault: Object.assign(new Error("c"), { code: "SQLITE_CORRUPT" }) };
    expect(run([corrupt]).reads).toBe(1);
    expect(run([{ state: "too_new", fault: new Error("t") }]).reads).toBe(1);
  });
});
