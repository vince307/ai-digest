import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDemoDbs, consumeToken, demoDbPath, openDemoWriter, requestLink } from "./db/demo";
import { clearReadOnlyHandles } from "./db/read-only";
import { runDemo, USAGE, type RunDemoDeps } from "./run-demo";

const NOW = new Date("2026-12-04T10:00:00.000Z");
const DAY = 86_400_000;
let root: string;
let out: string[];
let err: string[];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "run-demo-"));
  out = [];
  err = [];
});
afterEach(() => {
  closeDemoDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

const deps = (over: Partial<RunDemoDeps> = {}): RunDemoDeps => ({ root, env: {}, now: () => NOW, out: (l) => out.push(l), err: (l) => err.push(l), ...over });
const run = (...args: string[]) => runDemo(deps(), args);
const env = () => ({ AI_DIGEST_ROOT: root });
const enter = (address: string, now = NOW) => {
  const r = requestLink(openDemoWriter(env()), address, now);
  if (!r.ok) throw new Error("capped");
  consumeToken(openDemoWriter(env()), r.token, now);
};

describe("runDemo", () => {
  it("an absent store prints store=absent for counts, list and prune, exit 0, and creates nothing", async () => {
    for (const c of ["counts", "list", "prune"]) expect(await run(c), c).toBe(0);
    expect(out).toEqual(["demo: counts store=absent", "demo: list store=absent", "demo: prune store=absent"]);
    expect(existsSync(demoDbPath(env())!)).toBe(false);
  });

  it("counts prints numbers only; list is the one command that prints an address", async () => {
    enter("who@demo.test");
    expect(await run("counts")).toBe(0);
    expect(out).toEqual(["demo: counts contacts=1 new7d=1 sessions=1"]);
    out.length = 0;
    expect(await run("list")).toBe(0);
    expect(out).toEqual(["demo: contact first_entry=2026-12-04 entries=1 address=who@demo.test"]);
  });

  it("remove: ok, then not_found and invalid exit 1; no address is echoed", async () => {
    enter("who@demo.test");
    expect(await run("remove", "who@demo.test")).toBe(0);
    expect(await run("remove", "who@demo.test")).toBe(1);
    expect(await run("remove", "nonsense")).toBe(1);
    expect(out).toEqual(["demo: remove result=ok", "demo: remove result=not_found", "demo: remove result=invalid"]);
    expect(out.join("\n")).not.toContain("demo.test");
  });

  it("prune prints the counts left", async () => {
    enter("old@demo.test", new Date(NOW.getTime() - 400 * DAY));
    enter("new@demo.test");
    expect(await run("prune")).toBe(0);
    expect(out).toEqual(["demo: prune deleted=1 contacts=1"]);
  });

  it("usage errors are exit 2 with the usage line", async () => {
    expect(await run()).toBe(2);
    expect(await run("bogus")).toBe(2);
    expect(await run("counts", "extra")).toBe(2);
    expect(await run("remove")).toBe(2);
    expect(await run("prune", "x")).toBe(2);
    expect(err.every((l) => l === USAGE)).toBe(true);
    expect(USAGE).toBe("usage: demo counts | list | remove <address> | prune");
  });

  it("an unreadable store is exit 2 with `demo: <word> store=unavailable | Name CODE` on stderr", async () => {
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(demoDbPath(env())!, "not a database, only text");
    expect(await run("prune")).toBe(2);
    expect(err).toHaveLength(1);
    expect(err[0]).toMatch(/^demo: prune store=unavailable \| SqliteError SQLITE_NOTADB/);
  });

  it("ignores process.env for the root", async () => {
    expect(await runDemo(deps({ env: { AI_DIGEST_ROOT: "/nonexistent-elsewhere" } }), ["counts"])).toBe(0);
    expect(out).toEqual(["demo: counts store=absent"]);
  });
});
