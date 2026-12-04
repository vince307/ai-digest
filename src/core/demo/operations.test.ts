import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDemoDbs, consumeToken, demoDbPath, openDemoWriter, requestLink } from "../db/demo";
import { clearReadOnlyHandles } from "../db/read-only";
import { demoCounts, listDemoContacts, pruneDemo, removeDemoContact } from "./operations";

const NOW = new Date("2026-12-04T10:00:00.000Z");
const DAY = 86_400_000;
let root: string;
let env: Record<string, string | undefined>;
const deps = { now: () => NOW };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "demo-ops-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeDemoDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

const enter = (address: string, now = NOW) => {
  const r = requestLink(openDemoWriter(env), address, now);
  if (!r.ok) throw new Error("capped");
  consumeToken(openDemoWriter(env), r.token, now);
};

describe("demo operations", () => {
  it("an absent store answers absent for every operation and creates nothing", () => {
    expect(demoCounts(env, deps)).toMatchObject({ state: "absent", contacts: 0 });
    expect(listDemoContacts(env, deps)).toEqual({ state: "absent", contacts: [] });
    expect(pruneDemo(env, deps)).toMatchObject({ state: "absent", deleted: 0 });
    expect(removeDemoContact(env, "a@demo.test", deps)).toBe("not_found");
    expect(existsSync(demoDbPath(env)!)).toBe(false);
  });

  it("counts, lists and removes through the normalised address", () => {
    enter("who@demo.test");
    expect(demoCounts(env, deps)).toEqual({ state: "ok", contacts: 1, new7d: 1, sessions: 1 });
    expect(listDemoContacts(env, deps)).toMatchObject({ state: "ok", contacts: [{ address: "who@demo.test", entries: 1 }] });
    expect(removeDemoContact(env, "  WHO@demo.test ", deps)).toBe("ok");
    expect(removeDemoContact(env, "who@demo.test", deps)).toBe("not_found");
    expect(removeDemoContact(env, "not an address", deps)).toBe("invalid");
  });

  it("prune reports the counts left", () => {
    enter("old@demo.test", new Date(NOW.getTime() - 400 * DAY));
    enter("new@demo.test");
    expect(pruneDemo(env, deps)).toMatchObject({ state: "ok", deleted: 1, contacts: 1 });
  });

  it("a writer fault is busy for SQLITE_BUSY and failed otherwise; the fault name reaches onFault", () => {
    enter("a@demo.test");
    const busy = () => {
      throw Object.assign(new Error("x"), { code: "SQLITE_BUSY" });
    };
    const bad = () => {
      throw new Error("boom");
    };
    const seen: unknown[] = [];
    expect(removeDemoContact(env, "a@demo.test", { ...deps, openWriter: busy, onFault: (e) => seen.push(e) })).toBe("busy");
    expect(removeDemoContact(env, "a@demo.test", { ...deps, openWriter: bad, onFault: (e) => seen.push(e) })).toBe("failed");
    expect(seen).toHaveLength(2);
    expect(pruneDemo(env, { ...deps, openWriter: busy }).state).toBe("busy");
    expect(pruneDemo(env, { ...deps, openWriter: bad })).toMatchObject({ state: "unavailable", fault: "Error" });
  });

  it("an unreadable file is unavailable with the fault name and code", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(demoDbPath(env)!, "this is not a database file at all, just text");
    expect(pruneDemo(env, deps)).toMatchObject({ state: "unavailable", fault: expect.stringMatching(/^SqliteError SQLITE_NOTADB/) });
  });
});
