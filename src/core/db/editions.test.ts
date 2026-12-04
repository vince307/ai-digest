import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearReadOnlyHandles } from "./read-only";
import { closeEditionsDbs, createEditionStore, editionsDbPath, editionsMigrationsDir, openEditionsWriter, withEditionsRead } from "./editions";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-12-01T05:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const store = () => createEditionStore(openEditionsWriter(root));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "editions-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeEditionsDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("absent file", () => {
  it("a reader answers none and creates nothing", () => {
    expect(withEditionsRead(env, () => 1)).toEqual({ ok: false, state: "none" });
    expect(existsSync(editionsDbPath(root))).toBe(false);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("the first writer creates data/editions.db at user_version 1 and a reader then sees it", () => {
    expect(editionsDbPath(root)).toBe(join(root, "data", "editions.db"));
    const db = openEditionsWriter(root);
    expect(existsSync(editionsDbPath(root))).toBe(true);
    expect(db.pragma("user_version", { simple: true })).toBe(1);
    const r = withEditionsRead(env, (d) => d.pragma("user_version", { simple: true }));
    expect(r).toEqual({ ok: true, value: 1 });
  });
});

describe("migration", () => {
  it("applying 0001 again to a file holding the tables at user_version 0 succeeds", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(editionsDbPath(root));
    raw.exec(readFileSync(join(editionsMigrationsDir, "0001_editions.sql"), "utf8"));
    raw.pragma("user_version = 0");
    raw.close();
    expect(() => openEditionsWriter(root)).not.toThrow();
  });

  it("a newer user_version is unavailable for the reader", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(editionsDbPath(root));
    raw.pragma("user_version = 2");
    raw.close();
    expect(withEditionsRead(env, () => 1)).toEqual({ ok: false, state: "unavailable", code: "DB_TOO_NEW" });
  });
});

describe("CHECKs", () => {
  const insert = (label: string, week: string, slot: number) =>
    openEditionsWriter(root)
      .prepare("INSERT INTO editions (label, week, slot, path, created_at, built_at) VALUES (?, ?, ?, 'p', 'c', 'b')")
      .run(label, week, slot);

  it("accepts the Tuesday and Friday labels", () => {
    expect(() => insert("2026-W49-2", "2026-W49", 2)).not.toThrow();
    expect(() => insert("2026-W49-5", "2026-W49", 5)).not.toThrow();
  });
  it("refuses a weekday that is no slot, a bare week label and a label that disagrees with its columns", () => {
    expect(() => insert("2026-W49-3", "2026-W49", 3)).toThrow();
    expect(() => insert("2026-W49", "2026-W49", 5)).toThrow();
    expect(() => insert("2026-W49-2", "2026-W48", 2)).toThrow();
    expect(() => insert("2026-W49-2", "2026-W49", 5)).toThrow();
  });
  it("refuses an item attributed to an unknown edition", () => {
    const db = openEditionsWriter(root);
    db.pragma("foreign_keys = ON");
    expect(() => db.prepare("INSERT INTO edition_items (item_id, edition, added_at) VALUES ('v1', '2026-W49-5', 'x')").run()).toThrow();
  });
});

describe("the store", () => {
  it("saveBuilt inserts an edition row with week and slot from the label, a second call only moves built_at", () => {
    const s = store();
    s.saveBuilt("2026-W49-2", "digest/2026-W49.md", T0);
    s.saveBuilt("2026-W49-2", "digest/other.md", at(60_000));
    expect(s.edition("2026-W49-2")).toEqual({
      label: "2026-W49-2",
      week: "2026-W49",
      slot: 2,
      path: "digest/2026-W49.md",
      createdAt: T0.toISOString(),
      builtAt: at(60_000).toISOString(),
      sendStartedAt: null,
      sentAt: null,
    });
    expect(s.edition("2026-W49-5")).toBeUndefined();
  });

  it("editionsOfWeek is ascending and latest is the greatest label across weeks", () => {
    const s = store();
    s.saveBuilt("2026-W49-5", "p", T0);
    s.saveBuilt("2026-W49-2", "p", T0);
    s.saveBuilt("2026-W50-2", "p", T0);
    expect(s.editionsOfWeek("2026-W49").map((e) => e.label)).toEqual(["2026-W49-2", "2026-W49-5"]);
    expect(s.latest()?.label).toBe("2026-W50-2");
    expect(createEditionStore(openEditionsWriter(mkdtempSync(join(tmpdir(), "editions-e-")))).latest()).toBeUndefined();
  });

  it("latestSent skips a newer unsent label and is undefined when none is sent", () => {
    const s = store();
    expect(s.latestSent()).toBeUndefined();
    s.saveBuilt("2026-W49-5", "p", T0);
    s.saveBuilt("2026-W50-2", "p", T0);
    expect(s.latestSent()).toBeUndefined();
    s.markSent("2026-W49-5", at(1000));
    expect(s.latestSent()?.label).toBe("2026-W49-5");
    s.markSent("2026-W50-2", at(2000));
    expect(s.latestSent()?.label).toBe("2026-W50-2");
  });

  it("attribute records the claims and attributions(week) maps item to edition only for that week", () => {
    const s = store();
    s.saveBuilt("2026-W49-2", "p", T0);
    s.saveBuilt("2026-W49-5", "p", T0);
    s.saveBuilt("2026-W50-2", "p", T0);
    s.attribute("2026-W49-2", ["a", "b"], T0);
    s.attribute("2026-W49-5", ["c"], T0);
    s.attribute("2026-W50-2", ["d"], T0);
    expect(s.attributions("2026-W49")).toEqual({ a: "2026-W49-2", b: "2026-W49-2", c: "2026-W49-5" });
    s.attribute("2026-W49-5", ["a"], T0);
    expect(s.attributions("2026-W49").a).toBe("2026-W49-2");
  });

  it("beginSend: missing edition, fresh, then auto refuses uncertain and sent, explicit goes through", () => {
    const s = store();
    expect(s.beginSend("2026-W49-5", at(0), "auto")).toEqual({ state: "missing", previous: null });
    s.saveBuilt("2026-W49-5", "p", T0);
    expect(s.beginSend("2026-W49-5", at(1000), "auto")).toEqual({ state: "fresh", previous: null });
    expect(s.edition("2026-W49-5")?.sendStartedAt).toBe(at(1000).toISOString());
    expect(s.beginSend("2026-W49-5", at(2000), "auto")).toEqual({ state: "uncertain", previous: at(1000).toISOString() });
    s.markSent("2026-W49-5", at(3000));
    expect(s.edition("2026-W49-5")?.sentAt).toBe(at(3000).toISOString());
    expect(s.beginSend("2026-W49-5", at(4000), "auto")).toEqual({ state: "sent", previous: at(1000).toISOString() });
    expect(s.beginSend("2026-W49-5", at(5000), "explicit")).toEqual({ state: "fresh", previous: at(1000).toISOString() });
    expect(s.edition("2026-W49-5")?.sendStartedAt).toBe(at(5000).toISOString());
  });

  it("restoreSendStarted writes the previous marker back", () => {
    const s = store();
    s.saveBuilt("2026-W49-5", "p", T0);
    s.beginSend("2026-W49-5", at(1000), "auto");
    s.restoreSendStarted("2026-W49-5", null);
    expect(s.edition("2026-W49-5")?.sendStartedAt).toBeNull();
  });

  it("unsentBefore lists unsent labels strictly before the given one, ascending, across weeks", () => {
    const s = store();
    for (const l of ["2026-W50-2", "2026-W49-5", "2026-W48-5", "2026-W49-2", "2026-W50-5"]) s.saveBuilt(l, "p", T0);
    s.markSent("2026-W48-5", at(1));
    expect(s.unsentBefore("2026-W50-2")).toEqual(["2026-W49-2", "2026-W49-5"]);
    expect(s.unsentBefore("2026-W50-5")).toEqual(["2026-W49-2", "2026-W49-5", "2026-W50-2"]);
    expect(s.unsentBefore("2026-W48-5")).toEqual([]);
  });

  it("an unsentBefore row with an uncertain marker still counts as unsent (no sent_at)", () => {
    const s = store();
    s.saveBuilt("2026-W49-2", "p", T0);
    s.saveBuilt("2026-W49-5", "p", T0);
    s.beginSend("2026-W49-2", at(1), "auto");
    expect(s.unsentBefore("2026-W49-5")).toEqual(["2026-W49-2"]);
  });
});
