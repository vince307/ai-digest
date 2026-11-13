import { describe, expect, it } from "vitest";
import { countMaterials, itemIdFromParam, MAX_QUERY, parseItemQuery } from "./item-query";

describe("parseItemQuery", () => {
  it("reads every filter and the page", () => {
    expect(
      parseItemQuery({ q: " agenci ", source: "@okchan", verdict: "watch", week: "2026-W45", tag: "mcp", page: "3" }),
    ).toEqual({
      q: "agenci",
      source: "@okchan",
      verdict: "watch",
      week: "2026-W45",
      tag: "mcp",
      page: 3,
    });
  });

  it("ignores unknown keys and invalid values and never throws", () => {
    expect(parseItemQuery({ verdict: "best", week: "W45", page: "-2", evil: "1", tag: "" })).toEqual({
      q: "",
      source: null,
      verdict: null,
      week: null,
      tag: null,
      page: 1,
    });
    expect(parseItemQuery({ page: "abc" }).page).toBe(1);
    expect(parseItemQuery({ page: "1.5" }).page).toBe(1);
  });

  it("accepts the unclaimed week and the no-verdict filter", () => {
    expect(parseItemQuery({ week: "none", verdict: "none" })).toMatchObject({ week: "none", verdict: "none" });
  });

  it("takes the first value of an array and caps the search text", () => {
    expect(parseItemQuery({ verdict: ["skim", "watch"], tag: ["a", "b"] })).toMatchObject({
      verdict: "skim",
      tag: "a",
    });
    expect(parseItemQuery({ q: "x".repeat(MAX_QUERY + 50) }).q).toHaveLength(MAX_QUERY);
  });
});

describe("itemIdFromParam", () => {
  it("round-trips encodeURIComponent for a video id and a post id", () => {
    for (const id of ["dQw4w9WgXcQ", "a-b_c1234567", "post-0123456789abcdef"]) {
      expect(itemIdFromParam(encodeURIComponent(id))).toBe(id);
    }
  });

  it("refuses path tricks, bad escapes, empty and overlong values", () => {
    for (const raw of ["../x", "%2F", "%2e%2e%2fx", "%E0%A4%A", "", "a".repeat(65), "a b", "x%00y"]) {
      expect(itemIdFromParam(raw)).toBeNull();
    }
  });
});

describe("countMaterials", () => {
  it("uses the Polish plural forms", () => {
    expect(countMaterials(0)).toBe("0 materiałów");
    expect(countMaterials(1)).toBe("1 materiał");
    expect(countMaterials(2)).toBe("2 materiały");
    expect(countMaterials(4)).toBe("4 materiały");
    expect(countMaterials(5)).toBe("5 materiałów");
    expect(countMaterials(12)).toBe("12 materiałów");
    expect(countMaterials(14)).toBe("14 materiałów");
    expect(countMaterials(22)).toBe("22 materiały");
    expect(countMaterials(112)).toBe("112 materiałów");
  });
});
