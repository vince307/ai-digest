import { describe, expect, it } from "vitest";
import { activeFilterChips, itemsHref } from "./query-links";
import type { ItemQuery } from "../../core/status/item-query";

const EMPTY: ItemQuery = { q: "", source: null, verdict: null, week: null, tag: null, page: 1 };
const FULL: ItemQuery = { q: "agent", source: "@chan", verdict: "watch", week: "2026-W45", tag: "mcp", page: 3 };

describe("itemsHref", () => {
  it("is /items for an empty query", () => {
    expect(itemsHref(EMPTY)).toBe("/items");
    expect(itemsHref({})).toBe("/items");
  });

  it("orders the params q, source, verdict, week, tag, page", () => {
    expect(itemsHref(FULL)).toBe("/items?q=agent&source=%40chan&verdict=watch&week=2026-W45&tag=mcp&page=3");
  });

  it("drops page 1 and empty values", () => {
    expect(itemsHref({ ...FULL, page: 1, q: "", tag: null })).toBe("/items?source=%40chan&verdict=watch&week=2026-W45");
  });

  it("merges overrides over the query", () => {
    expect(itemsHref({ verdict: "watch" }, { week: "none" })).toBe("/items?verdict=watch&week=none");
    expect(itemsHref(FULL, { page: 1 })).toBe("/items?q=agent&source=%40chan&verdict=watch&week=2026-W45&tag=mcp");
  });

  it("encodes Polish characters", () => {
    expect(itemsHref({ q: "zażółć gęślą" })).toBe("/items?q=za%C5%BC%C3%B3%C5%82%C4%87+g%C4%99%C5%9Bl%C4%85");
  });
});

describe("activeFilterChips", () => {
  const labels = { source: { "@chan": "Kanał Jeden" } };

  it("is empty with no filter and never makes a chip of q", () => {
    expect(activeFilterChips(EMPTY, labels)).toEqual([]);
    expect(activeFilterChips({ ...EMPTY, q: "x" }, labels)).toEqual([]);
  });

  it("lists source, verdict, week, tag in that order with labels", () => {
    const chips = activeFilterChips(FULL, labels);
    expect(chips.map((c) => [c.key, c.label])).toEqual([
      ["source", "Kanał Jeden"],
      ["verdict", "Warto obejrzeć"],
      ["week", "Tydzień 45 · 2026"],
      ["tag", "mcp"],
    ]);
  });

  it("each href lacks only its own key and resets the page", () => {
    const [source, verdict, week, tag] = activeFilterChips(FULL, labels);
    expect(source.href).toBe("/items?q=agent&verdict=watch&week=2026-W45&tag=mcp");
    expect(verdict.href).toBe("/items?q=agent&source=%40chan&week=2026-W45&tag=mcp");
    expect(week.href).toBe("/items?q=agent&source=%40chan&verdict=watch&tag=mcp");
    expect(tag.href).toBe("/items?q=agent&source=%40chan&verdict=watch&week=2026-W45");
  });

  it("names the none values and falls back to the raw source key", () => {
    const chips = activeFilterChips({ ...EMPTY, source: "@zzz", verdict: "none", week: "none" }, labels);
    expect(chips.map((c) => c.label)).toEqual(["@zzz", "Bez werdyktu", "Jeszcze nie w digeście"]);
  });
});
