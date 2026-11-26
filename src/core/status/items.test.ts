import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { classifyPost, classifyVideo, validateSummary } from "../db/digests";
import { createSummaryStore } from "../db/summaries";
import { createItemBrowseStore } from "../db/item-browse";
import { clearReadOnlyHandles, readOnlyHandle } from "../db/read-only";
import { resetPortalLog } from "../portal/log";
import { ACCEPTED, FEED, IDS, makeRoot, migrationsDir, NOW, openSeeded, seedMany, TRANSCRIPT_ONLY_WORD, type Seeded } from "./items.fixture";
import { engineMigrationsDir, migrationCount } from "../db/open";
import { itemExists, readItem, readItemList, REMOVED_SOURCE_LABEL, type ItemListOk } from "./items";
import { itemVerdict } from "./verdict";
import { PAGE_SIZE, parseItemQuery } from "./item-query";

let s: Seeded & { cleanup: () => void };
const env = () => ({ AI_DIGEST_ROOT: s.root });
const query = (o: Record<string, string> = {}) => parseItemQuery(o);
beforeEach(() => {
  s = openSeeded();
  clearReadOnlyHandles();
  resetPortalLog();
});
afterEach(() => {
  clearReadOnlyHandles();
  s.cleanup();
  rmSync(s.root, { recursive: true, force: true });
});

function list(o: Record<string, string> = {}): ItemListOk {
  const r = readItemList(env(), query(o), NOW, { log: { logError: () => {} } });
  if (r.state !== "ok") throw new Error(`list is ${r.state}`);
  return r;
}
const ids = (o: Record<string, string> = {}) => list(o).rows.map((r) => r.id);

describe("readItemList", () => {
  it("lists every accepted item once and nothing else", () => {
    const r = list();
    expect(r.total).toBe(ACCEPTED);
    expect(r.rows).toHaveLength(ACCEPTED);
    expect(new Set(ids()).size).toBe(ACCEPTED);
    expect(ids()).not.toContain(IDS.pending);
    expect(ids()).not.toContain(IDS.short);
    expect(r.empty).toBe("none");
  });

  it("gives each row the state and verdict of the engine's own classifiers", () => {
    const cutoff = new Date(NOW.getTime() - 48 * 3600_000).toISOString();
    const raw = new Map(createItemBrowseStore(s.db).rows(cutoff).map((r) => [r.id, r]));
    const states = new Set<string>();
    for (const row of list().rows) {
      const r = raw.get(row.id)!;
      const cls = r.kind === "video" ? classifyVideo(r) : classifyPost(r);
      const v = r.json == null ? null : validateSummary(r.json);
      const expected = itemVerdict(cls, v?.ok ? v.summary : undefined);
      expect(row.verdict, row.id).toBe(expected);
      const state = cls.kind === "held" ? "waiting" : cls.kind === "invalid" ? "invalid" : cls.cause === "summary" ? "ready" : cls.cause === "transcript" ? "no_transcript" : "summary_failed";
      expect(row.state, row.id).toBe(state);
      states.add(row.state);
    }
    expect([...states].sort()).toEqual(["invalid", "no_transcript", "ready", "summary_failed", "waiting"]);
  });

  it("marks a partial post and carries tags, week and the source label", () => {
    const by = new Map(list().rows.map((r) => [r.id, r]));
    expect(by.get(IDS.postPartial)).toMatchObject({ partial: true, kind: "post", source: "blog-ok.example", state: "ready" });
    expect(by.get(IDS.postFull)).toMatchObject({ partial: false, week: "2026-W46" });
    expect(by.get(IDS.ready)).toMatchObject({ tags: ["agents", "mcp"], week: "2026-W45", source: "@okchan", verdict: "watch" });
    expect(by.get(IDS.gone)?.source).toBe("Usunięte źródło");
    expect(by.get(IDS.other)?.source).toBe("@other");
  });

  it("labels a video of a removed channel „Usunięte źródło” in the row and the source option, filtering still by its id", () => {
    const r = list();
    expect(r.rows.find((x) => x.id === IDS.gone)).toMatchObject({ source: REMOVED_SOURCE_LABEL, sourceKey: "UCgone" });
    expect(r.sources.find((x) => x.value === "UCgone")?.label).toBe(REMOVED_SOURCE_LABEL);
    expect(ids({ source: "UCgone" })).toEqual([IDS.gone]);
    const one = readItem(env(), IDS.gone, NOW, { log: { logError: () => {} } });
    expect(one.state === "ok" && one.item.source).toBe(REMOVED_SOURCE_LABEL);
  });

  it("keeps the raw channel id when channels.json is missing (an empty cache marks nothing removed)", () => {
    rmSync(join(s.root, "data", "channels.json"));
    const r = list();
    expect(r.rows.find((x) => x.id === IDS.gone)).toMatchObject({ source: "UCgone", sourceKey: "UCgone" });
    expect(r.rows.find((x) => x.id === IDS.ready)?.source).toBe("UCokchan");
    expect(r.sources.find((x) => x.value === "UCgone")?.label).toBe("UCgone");
    expect(ids({ source: "UCgone" })).toEqual([IDS.gone]);
  });

  it("filters by source: a handle through channels.json, a feed URL, a removed source by its id", () => {
    expect(ids({ source: "@okchan" })).toContain(IDS.ready);
    expect(ids({ source: "@okchan" })).not.toContain(IDS.other);
    expect(ids({ source: FEED }).sort()).toEqual([IDS.postFull, IDS.postPartial, IDS.postWait].sort());
    expect(ids({ source: "UCgone" })).toEqual([IDS.gone]);
    expect(ids({ source: "@other" })).toEqual([IDS.other]);
  });

  it("filters by verdict, none included (invalid and non-ready items have none)", () => {
    expect(ids({ verdict: "watch" }).sort()).toEqual([IDS.ready, IDS.gone, IDS.postFull].sort());
    expect(ids({ verdict: "skim" })).toContain(IDS.postPartial);
    expect(ids({ verdict: "skip" }).sort()).toEqual([IDS.oldWeek, IDS.skip].sort());
    const none = ids({ verdict: "none" });
    expect(none).toEqual(expect.arrayContaining([IDS.invalid, IDS.ncOld, IDS.ncYoung, IDS.blockedUnder, IDS.blockedAt, IDS.failed, IDS.postWait]));
    expect(none).not.toContain(IDS.ready);
  });

  it("filters by claimed week and by none", () => {
    expect(ids({ week: "2026-W46" }).sort()).toEqual([IDS.skim, IDS.postFull].sort());
    expect(ids({ week: "2025-W52" })).toEqual([IDS.oldWeek]);
    expect(ids({ week: "none" })).toHaveLength(ACCEPTED - 4);
    expect(ids({ week: "none" })).not.toContain(IDS.ready);
  });

  it("filters by tag and combines filters", () => {
    expect(ids({ tag: "agents" }).sort()).toEqual([IDS.ready, IDS.skim].sort());
    expect(ids({ tag: "agents", verdict: "skim" })).toEqual([IDS.skim]);
    expect(ids({ tag: "agents", week: "2026-W45", source: "@okchan", q: "łańcuch" })).toEqual([IDS.ready]);
    expect(list({ tag: "agents", verdict: "skip" }).empty).toBe("no_match");
  });

  it("searches the title and the summary with Polish case folding, both ways", () => {
    expect(ids({ q: "łańcuch" })).toEqual([IDS.ready]);
    expect(ids({ q: "ŁAŃCUCH" })).toEqual([IDS.ready]);
    expect(ids({ q: "krótko o ŁAŃCUCHU" })).toEqual([IDS.ready]);
    expect(ids({ q: "tytuł" })).toEqual([]);
  });

  it("treats % and _ literally", () => {
    expect(ids({ q: "100%" })).toEqual([IDS.skip]);
    expect(ids({ q: "a_b" })).toEqual([IDS.skip]);
    expect(ids({ q: "a%b" })).toEqual([]);
    expect(ids({ q: "%" })).toEqual([IDS.skip]);
  });

  it("never matches JSON key names, and never searches a transcript or a post text", () => {
    expect(ids({ q: "tldr" })).toEqual([]);
    expect(ids({ q: "verdict_reason" })).toEqual([]);
    expect(ids({ q: TRANSCRIPT_ONLY_WORD })).toEqual([]);
    expect(ids({ q: "fragment wpisu" })).toEqual([]);
  });

  it("does not take a verdict from an invalid stored summary", () => {
    expect(ids({ verdict: "watch" })).not.toContain(IDS.invalid);
    expect(list().rows.find((r) => r.id === IDS.invalid)).toMatchObject({ state: "invalid", verdict: "none" });
  });

  it("orders: not-yet-in-a-digest first, then weeks descending, then newest first", () => {
    const rows = list().rows;
    const weeks = rows.map((r) => r.week);
    const firstClaimed = weeks.findIndex((w) => w !== null);
    expect(weeks.slice(0, firstClaimed).every((w) => w === null)).toBe(true);
    expect(weeks.slice(firstClaimed)).toEqual(["2026-W46", "2026-W46", "2026-W45", "2025-W52"]);
    const unclaimed = rows.slice(0, firstClaimed).map((r) => r.publishedAt);
    expect([...unclaimed].sort().reverse()).toEqual(unclaimed);
    expect(rows.slice(firstClaimed, firstClaimed + 2).map((r) => r.id)).toEqual([IDS.postFull, IDS.skim]);
  });

  it("offers the sources (yaml plus removed), claimed weeks and the most frequent tags", () => {
    const r = list();
    expect(r.sources.map((x) => x.value)).toEqual(expect.arrayContaining(["@okchan", "@other", FEED, "UCgone"]));
    expect(r.sources.find((x) => x.value === FEED)?.label).toBe("blog-ok.example");
    expect(r.weeks.map((w) => w.week)).toEqual(["2026-W46", "2026-W45", "2025-W52"]);
    expect(r.tags.slice(0, 2)).toEqual(["agents", "blogs"]);
    expect(r.tags).toContain("mcp");
  });

  it("explains an empty result: no items at all versus no match", () => {
    expect(list({ q: "nic takiego" })).toMatchObject({ empty: "no_match", total: 0, rows: [] });
    s.db.prepare("UPDATE items SET filter_status = 'too_old'").run();
    expect(list()).toMatchObject({ empty: "no_items", total: 0 });
  });
});

describe("readItemList paging", () => {
  it("pages by PAGE_SIZE: the pages together are the unfiltered list with no duplicate; a page past the end clamps", () => {
    seedMany(s.db, 120);
    const total = ACCEPTED + 120;
    const first = list();
    expect(first).toMatchObject({ total, pages: Math.ceil(total / PAGE_SIZE), page: 1 });
    expect(first.rows).toHaveLength(PAGE_SIZE);
    const seen: string[] = [];
    for (let p = 1; p <= first.pages; p++) seen.push(...ids({ page: String(p) }));
    expect(seen).toHaveLength(total);
    expect(new Set(seen).size).toBe(total);
    const last = list({ page: "999" });
    expect(last.page).toBe(first.pages);
    expect(last.rows).toHaveLength(total - PAGE_SIZE * (first.pages - 1));
    expect(list({ q: "agentach", page: "2" }).total).toBe(120);
  });
});

describe("readItemList failures", () => {
  it("is unavailable for a root that is not configured and for a missing database", () => {
    expect(readItemList({}, query(), NOW, { log: { logError: () => {} } })).toEqual({ state: "unavailable", reason: "not_configured" });
    const bare = makeRoot();
    const r = readItemList({ AI_DIGEST_ROOT: bare.root }, query(), NOW, { log: { logError: () => {} } });
    expect(r).toMatchObject({ state: "unavailable", reason: "SQLITE_CANTOPEN" });
    rmSync(bare.root, { recursive: true, force: true });
  });

  it("is busy when the engine holds the database, through the injected opener", () => {
    const busy = Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
    const r = readItemList(env(), query(), NOW, {
      open: () => {
        throw busy;
      },
      log: { logError: () => {} },
    });
    expect(r).toEqual({ state: "busy" });
    expect(readItem(env(), IDS.ready, NOW, { open: () => { throw busy; }, log: { logError: () => {} } })).toEqual({ state: "busy" });
    expect(itemExists(env(), IDS.ready, NOW, { open: () => { throw busy; }, log: { logError: () => {} } })).toBe("unknown");
  });

  it("never reads the engine DB for writing: byte-identical at its version after 20 list and 20 detail reads, writes refused", () => {
    s.db.close();
    const sha = () => createHash("sha256").update(readFileSync(s.dbFile)).digest("hex");
    const version = () => {
      const raw = new Database(s.dbFile, { readonly: true });
      const v = raw.pragma("user_version", { simple: true });
      raw.close();
      return v;
    };
    const before = sha();
    const v0 = version();
    const opened: Database.Database[] = [];
    const open = (p: string) => {
      const d = new Database(p, { readonly: true, fileMustExist: true });
      opened.push(d);
      return d;
    };
    for (let i = 0; i < 20; i++) {
      expect(readItemList(env(), query(), NOW, { open, log: { logError: () => {} } }).state).toBe("ok");
      expect(readItem(env(), IDS.ready, NOW, { open, log: { logError: () => {} } }).state).toBe("ok");
    }
    expect(sha()).toBe(before);
    expect(version()).toBe(v0);
    expect(opened).toHaveLength(1);
    expect(() => opened[0]!.prepare("DELETE FROM items").run()).toThrow(/readonly/i);
    const h = readOnlyHandle(s.dbFile, migrationsDir);
    expect(h.ok).toBe(true);
    s.db = new Database(s.dbFile);
  });
});

describe("itemExists", () => {
  it("answers yes for an accepted id and no for unknown, non-accepted and malformed ids", () => {
    const x = (id: string) => itemExists(env(), id, NOW);
    expect(x(IDS.ready)).toBe("yes");
    expect(x(IDS.postFull)).toBe("yes");
    expect(x(IDS.pending)).toBe("no");
    expect(x(IDS.short)).toBe("no");
    expect(x("unknownid001")).toBe("no");
    expect(x("../x")).toBe("no");
    expect(x("%2F")).toBe("no");
    expect(x("")).toBe("no");
  });

  it("answers unknown, never no, when the root cannot be read", () => {
    expect(itemExists({}, IDS.ready, NOW)).toBe("unknown");
    const bare = makeRoot();
    expect(itemExists({ AI_DIGEST_ROOT: bare.root }, IDS.ready, NOW)).toBe("unknown");
    rmSync(bare.root, { recursive: true, force: true });
  });
});

describe("readItem", () => {
  const item = (id: string) => {
    const r = readItem(env(), id, NOW, { log: { logError: () => {} } });
    if (r.state !== "ok") throw new Error(`item is ${r.state}`);
    return r.item;
  };

  it("gives a ready video its summary and transcript", () => {
    const i = item(IDS.ready);
    expect(i).toMatchObject({ state: "ready", verdict: "watch", source: "@okchan", week: "2026-W45" });
    expect(i.summary).toMatchObject({ tldr: "Krótko o łańcuchu", verdict_reason: "powód" });
    expect(i.text).toEqual({ kind: "transcript", text: `pełny tekst ${TRANSCRIPT_ONLY_WORD}`, complete: true });
  });

  it("gives a partial post its text with the partial flag", () => {
    const i = item(IDS.postPartial);
    expect(i.text).toEqual({ kind: "post", text: "fragment wpisu", complete: false });
    expect(i).toMatchObject({ partial: true, kind: "post" });
  });

  it("shows the state, not a summary, for no captions, a blocked transcript, a failed summary and an invalid one", () => {
    expect(item(IDS.ncOld)).toMatchObject({ state: "no_transcript", summary: null, text: null, transcriptStatus: "no_captions" });
    expect(item(IDS.blockedUnder)).toMatchObject({ state: "waiting", summary: null, transcriptStatus: "blocked" });
    expect(item(IDS.blockedAt)).toMatchObject({ state: "no_transcript", transcriptStatus: "blocked" });
    expect(item(IDS.failed)).toMatchObject({ state: "summary_failed", summary: null, failureReason: "model said no" });
    expect(item(IDS.invalid)).toMatchObject({ state: "invalid", verdict: "none", summary: null });
    expect(item(IDS.invalid).invalidReason).toMatch(/schema/);
  });

  it("an invalid summary whose retries are spent is a failed summary, not an unreadable one (OB-335)", () => {
    for (let i = 0; i < 3; i++) createSummaryStore(s.db).recordFailure(IDS.invalid, "model said no", "2026-11-10T02:00:00Z");
    expect(item(IDS.invalid)).toMatchObject({ state: "summary_failed", verdict: "none", summary: null, failureReason: "model said no" });
    expect(list().rows.find((r) => r.id === IDS.invalid)).toMatchObject({ state: "summary_failed", verdict: "none" });
  });

  it("is not_found for a non-accepted, an unknown and a malformed id", () => {
    for (const id of [IDS.pending, IDS.short, "unknownid001", "../x"]) {
      expect(readItem(env(), id, NOW, { log: { logError: () => {} } })).toEqual({ state: "not_found" });
    }
  });
});

describe("timing", () => {
  it("a text-filtered list over 2 000 items stays under 250 ms (median of 5)", () => {
    seedMany(s.db, 2000);
    const times: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const r = readItemList(env(), query({ q: "żółć" }), NOW, { log: { logError: () => {} } });
      times.push(performance.now() - t0);
      expect(r.state === "ok" && r.total).toBe(2000);
    }
    times.sort((a, b) => a - b);
    expect(times[2]).toBeLessThan(250);
  });
});

describe("uncoded failures and sources.yaml", () => {
  const fakeOpen = () =>
    ({
      pragma: () => migrationCount(engineMigrationsDir),
      transaction: (f: () => unknown) => () => f(),
      prepare: () => {
        throw new TypeError("bug");
      },
      close: () => {},
    }) as never;

  it("itemExists answers unknown and logs on an uncoded throw", () => {
    const lines: string[] = [];
    expect(itemExists(env(), IDS.ready, NOW, { open: fakeOpen, log: { logError: (l) => void lines.push(l) } })).toBe("unknown");
    expect(lines).toEqual(["portal: engine_db=error | TypeError"]);
  });

  it("the list rethrows an uncoded throw instead of hiding it as unavailable", () => {
    expect(() => readItemList(env(), query(), NOW, { open: fakeOpen, log: { logError: () => {} } })).toThrow(TypeError);
  });

  it("an unreadable data/sources.yaml is logged as sources=invalid although the root file is fine", () => {
    writeFileSync(join(s.root, "data", "sources.yaml"), "youtube: [unterminated\n");
    const lines: string[] = [];
    const r = readItemList(env(), query(), NOW, { log: { logError: (l) => void lines.push(l) } });
    expect(r.state).toBe("ok");
    expect(lines).toContain("portal: sources=invalid");
  });

  it("an unreadable sources.yaml is logged as sources=invalid before the list goes on without it", () => {
    writeFileSync(join(s.root, "sources.yaml"), "youtube: [unterminated\n");
    const lines: string[] = [];
    const r = readItemList(env(), query(), NOW, { log: { logError: (l) => void lines.push(l) } });
    expect(r.state).toBe("ok");
    expect(lines).toContain("portal: sources=invalid");
  });
});
