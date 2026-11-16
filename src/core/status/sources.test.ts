import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({ list: null as null | (() => never) }));
vi.mock("../db/source-health", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../db/source-health")>();
  return {
    ...actual,
    createSourceHealthStore: (db: Parameters<typeof actual.createSourceHealthStore>[0]) => {
      const store = actual.createSourceHealthStore(db);
      return hooks.list ? { ...store, list: hooks.list } : store;
    },
  };
});

import { openDatabase } from "../db/open";
import { clearReadOnlyHandles } from "../db/read-only";
import { resetPortalLog } from "../portal/log";
import { engineDbPath } from "../paths";
import { readSourceStates } from "./sources";

const YAML = `youtube:
  - handle: "@okchan"
blogs:
  - url: "https://blog.example/feed"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
let root: string;
let lines: string[];
let spy: ReturnType<typeof vi.spyOn>;
const log = () => ({ logError: (l: string) => void lines.push(l) });

beforeEach(() => {
  resetPortalLog();
  clearReadOnlyHandles();
  hooks.list = null;
  lines = [];
  root = mkdtempSync(join(tmpdir(), "sources-status-"));
  writeFileSync(join(root, "sources.yaml"), YAML);
  spy = vi.spyOn(console, "error").mockImplementation((l: string) => void lines.push(String(l)));
});
afterEach(() => {
  spy.mockRestore();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

const seedDb = () => {
  mkdirSync(join(root, "data"), { recursive: true });
  openDatabase(engineDbPath(root)).close();
};

describe("readSourceStates", () => {
  it("a read pass throwing a plain TypeError answers unavailable instead of throwing, with one line", () => {
    seedDb();
    hooks.list = () => {
      throw new TypeError("secret detail");
    };
    const r = readSourceStates({ AI_DIGEST_ROOT: root }, { log: log() });
    expect(r).toEqual({ state: "unavailable", reason: "engine_error" });
    expect(lines).toEqual(["portal: engine_db=error | TypeError"]);
  });

  it("an unreadable sources.yaml is logged as sources=<word> and answered as sources_<word>", () => {
    writeFileSync(join(root, "sources.yaml"), "youtube: [unterminated\n");
    expect(readSourceStates({ AI_DIGEST_ROOT: root }, { log: log() })).toEqual({ state: "unavailable", reason: "sources_invalid" });
    expect(lines).toEqual(["portal: sources=invalid"]);
  });

  it("a database that cannot be opened logs engine_db=<state> and still lists the store's sources", () => {
    const r = readSourceStates({ AI_DIGEST_ROOT: root }, { log: log() });
    expect(r).toMatchObject({ statesKnown: false, sources: [expect.anything(), expect.anything()] });
    expect(lines).toEqual(["portal: engine_db=unavailable code=SQLITE_CANTOPEN"]);
  });

  it("lists the sources with their states when the database reads", () => {
    seedDb();
    const r = readSourceStates({ AI_DIGEST_ROOT: root }, { log: log() });
    expect(r).toMatchObject({ statesKnown: true });
    expect(lines).toEqual([]);
  });
});
