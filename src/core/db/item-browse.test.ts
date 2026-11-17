import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createItemBrowseStore, listPreviewCandidates } from "./item-browse";
import { createPostTextStore } from "./post-texts";
import { ACCEPTED, IDS, openSeeded, type Seeded } from "../status/items.fixture";

let s: Seeded & { cleanup: () => void };
beforeEach(() => {
  s = openSeeded();
});
afterEach(() => s.cleanup());
const CUTOFF = "2026-11-11T10:00:00.000Z";

describe("createItemBrowseStore", () => {
  it("lists every accepted item once and nothing else, never any text column", () => {
    const rows = createItemBrowseStore(s.db).rows(CUTOFF);
    expect(rows).toHaveLength(ACCEPTED);
    expect(new Set(rows.map((r) => r.id)).size).toBe(ACCEPTED);
    expect(rows.map((r) => r.id)).not.toContain(IDS.pending);
    expect(rows.map((r) => r.id)).not.toContain(IDS.short);
    for (const r of rows) expect(Object.keys(r)).not.toContain("text");
  });

  it("carries the claimed week, the text flags and the young-no-captions flag", () => {
    const store = createItemBrowseStore(s.db);
    expect(store.row(IDS.ready, CUTOFF)).toMatchObject({ week: "2026-W45", kind: "video", tStatus: "ok" });
    expect(store.row(IDS.skip, CUTOFF)?.week).toBeNull();
    expect(store.row(IDS.postPartial, CUTOFF)).toMatchObject({ kind: "post", textComplete: 0 });
    expect(store.row(IDS.postFull, CUTOFF)).toMatchObject({ textComplete: 1, week: "2026-W46" });
    expect(store.row(IDS.ncYoung, CUTOFF)?.ncYoung).toBe(1);
    expect(store.row(IDS.ncOld, CUTOFF)?.ncYoung).toBe(0);
  });

  it("gives no row for a pending, a rejected or an unknown id", () => {
    const store = createItemBrowseStore(s.db);
    expect(store.row(IDS.pending, CUTOFF)).toBeUndefined();
    expect(store.row(IDS.short, CUTOFF)).toBeUndefined();
    expect(store.row("nope", CUTOFF)).toBeUndefined();
  });

  it("counts items per claimed week, newest week first", () => {
    expect(createItemBrowseStore(s.db).weeks()).toEqual([
      { week: "2026-W46", count: 2 },
      { week: "2026-W45", count: 1 },
      { week: "2025-W52", count: 1 },
    ]);
  });
});

describe("PostTextStore.get", () => {
  it("returns the stored row, or undefined", () => {
    const store = createPostTextStore(s.db);
    expect(store.get(IDS.postPartial)).toMatchObject({ itemId: IDS.postPartial, complete: false, text: "fragment wpisu" });
    expect(store.get("post-none")).toBeUndefined();
  });
});

describe("listPreviewCandidates", () => {
  it("lists accepted videos with an ok transcript, newest first, and respects the limit", () => {
    const ids = listPreviewCandidates(s.db, "video", 50).map((c) => c.id);
    expect(ids[0]).toBe(IDS.ready);
    expect(ids).toContain(IDS.skim);
    expect(ids).not.toContain(IDS.ncOld); // no_captions: no text to summarise
    expect(ids).not.toContain(IDS.blockedAt);
    expect(ids).not.toContain(IDS.pending); // not accepted
    expect(ids).not.toContain(IDS.postFull);
    expect(listPreviewCandidates(s.db, "video", 2)).toHaveLength(2);
  });

  it("lists posts with a stored text only, and carries no text column", () => {
    const rows = listPreviewCandidates(s.db, "post", 20);
    const ids = rows.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining([IDS.postPartial, IDS.postFull, IDS.postWait]));
    expect(ids).not.toContain(IDS.ready);
    for (const r of rows) expect(Object.keys(r).sort()).toEqual(["id", "publishedAt", "title"]);
  });
});
