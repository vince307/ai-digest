import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeSettingsDbs, readSettingsState } from "./db/settings";
import { runSettings } from "./run-settings";

const SOURCES = `youtube:
  - handle: "@a"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
let root: string;
let out: string[];
let err: string[];
const run = (...args: string[]) => runSettings({ root, out: (l) => out.push(l), err: (l) => err.push(l) }, args);
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "run-settings-"));
  writeFileSync(join(root, "sources.yaml"), SOURCES);
  out = [];
  err = [];
  for (const k of ["AI_DIGEST_ROOT", "AI_DIGEST_ENGINE_ROOT"]) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  closeSettingsDbs();
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  rmSync(root, { recursive: true, force: true });
});

describe("settings show", () => {
  it("prints the filters, the model and per-kind lines; absent store, nothing created", async () => {
    expect(await run("show")).toBe(0);
    expect(out).toEqual([
      "filters min_duration_sec=180 max_age_days=10",
      "model=claude-sonnet-5-5 source=image",
      expect.stringMatching(/^prompt kind=summarise active=default sha=[0-9a-f]{8} versions=0$/),
      expect.stringMatching(/^prompt kind=summarise-post active=default sha=[0-9a-f]{8} versions=0$/),
      "pool thread=200000 day=1000000 source=default",
      "settings=absent",
    ]);
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
  });

  it("a stored model off the allow-list shows the image model summarise will use", async () => {
    expect(await run("set-model", "claude-opus-5-5")).toBe(0);
    closeSettingsDbs();
    const db = new Database(join(root, "data", "settings.db"));
    db.prepare("UPDATE settings SET value = 'claude-retired-1' WHERE key = 'model'").run();
    db.close();
    out = [];
    expect(await run("show")).toBe(0);
    expect(out[1]).toBe("model=claude-sonnet-5-5 source=image");
  });
});

describe("settings writes with no root variable in the process env (plan-review F2)", () => {
  it("writes <root>/data/settings.db and the data sources store of the resolved root", async () => {
    expect(await run("set-model", "claude-opus-5-5")).toBe(0);
    expect(await run("set-filters", "240", "21")).toBe(0);
    expect(existsSync(join(root, "data", "settings.db"))).toBe(true);
    expect(readFileSync(join(root, "data", "sources.yaml"), "utf8")).toContain("min_duration_sec: 240");
    expect(readSettingsState({ AI_DIGEST_ROOT: root })).toMatchObject({ state: "ok", model: "claude-opus-5-5" });
    out = [];
    await run("show");
    expect(out[0]).toBe("filters min_duration_sec=240 max_age_days=21");
    expect(out[1]).toBe("model=claude-opus-5-5 source=data");
    expect(out.at(-1)).toBe("settings=ok");
  });

  it("a stray AI_DIGEST_ENGINE_ROOT in the process env does not redirect the write", async () => {
    const other = mkdtempSync(join(tmpdir(), "run-settings-other-"));
    process.env.AI_DIGEST_ENGINE_ROOT = other;
    try {
      expect(await run("set-model", "claude-opus-5-5")).toBe(0);
      expect(existsSync(join(root, "data", "settings.db"))).toBe(true);
      expect(existsSync(join(other, "data", "settings.db"))).toBe(false);
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });
});

describe("restore and default", () => {
  it("default and restore are wired; a refusal is exit 1 with a Refused line", async () => {
    expect(await run("restore", "summarise", "5")).toBe(1);
    expect(err).toEqual(["Refused: not_found"]);
    err = [];
    expect(await run("default", "summarise")).toBe(0);
    expect(readSettingsState({ AI_DIGEST_ROOT: root })).toMatchObject({ state: "ok", active: { summarise: "default" } });
  });
});

describe("settings set-pool", () => {
  it("stores both sizes, show prints them with source=data", async () => {
    expect(await run("set-pool", "50000", "400000")).toBe(0);
    expect(out).toEqual(["ok"]);
    out = [];
    expect(await run("show")).toBe(0);
    expect(out).toContain("pool thread=50000 day=400000 source=data");
  });

  it("a refusal is exit 1 and writes nothing, not even the store", async () => {
    expect(await run("set-pool", "300000", "100000")).toBe(1);
    expect(err).toEqual(["Refused: out_of_range"]);
    err = [];
    expect(await run("set-pool", "5", "100000")).toBe(1);
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
  });

  it("bad arguments are usage, exit 2", async () => {
    for (const args of [["set-pool"], ["set-pool", "1"], ["set-pool", "a", "b"], ["set-pool", "1", "2", "3"]]) {
      err = [];
      expect(await run(...args), args.join(" ")).toBe(2);
      expect(err[0]).toContain("set-pool");
    }
  });

  it("show on a newer settings.db prints pool unreadable", async () => {
    mkdirSync(join(root, "data"));
    const db = new Database(join(root, "data", "settings.db"));
    db.pragma("user_version = 99");
    db.close();
    expect(await run("show")).toBe(0);
    expect(out).toContain("pool unreadable");
  });
});

describe("exit codes", () => {
  it("refused is 1", async () => {
    expect(await run("set-model", "gpt-5")).toBe(1);
    expect(err).toEqual(["Refused: unknown_model"]);
    err = [];
    expect(await run("set-filters", "0", "10")).toBe(1);
    expect(err).toEqual(["Refused: out_of_range"]);
  });

  it("usage is 2", async () => {
    for (const args of [[], ["bogus"], ["set-filters", "1"], ["set-filters", "a", "b"], ["set-model"], ["restore", "summarise"], ["restore", "nope", "1"], ["restore", "summarise", "x"], ["default"], ["default", "nope"], ["show", "extra"]]) {
      err = [];
      expect(await run(...args), args.join(" ")).toBe(2);
      expect(err.length).toBeGreaterThan(0);
    }
  });

  it("a failed write is 2 with an Error line", async () => {
    writeFileSync(join(root, "sources.yaml"), "youtube: [");
    expect(await run("set-filters", "240", "21")).toBe(2);
    expect(err[0]).toMatch(/^Error: /);
  });
});
