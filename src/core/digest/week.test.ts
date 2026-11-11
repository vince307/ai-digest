import { describe, expect, it } from "vitest";
import { isoWeek, polishRange, warsawDate } from "./week";

describe("isoWeek", () => {
  it.each([
    ["2026-11-13T05:00:00Z", 2026, 46],
    ["2026-11-08T22:30:00Z", 2026, 45], // Sunday 23:30 Warsaw (CET)
    ["2026-11-08T23:30:00Z", 2026, 46], // Monday 00:30 Warsaw
    ["2027-01-01T05:00:00Z", 2026, 53],
    ["2027-01-04T05:00:00Z", 2027, 1],
    ["2026-07-05T22:30:00Z", 2026, 28], // Monday 00:30 Warsaw (CEST)
    ["2026-07-05T21:30:00Z", 2026, 27], // Sunday 23:30 Warsaw (CEST)
  ])("labels %s as week-year %i week %i in Warsaw time", (iso, year, week) => {
    const r = isoWeek(new Date(iso));
    expect(r).toEqual({ year, week, label: `${year}-W${String(week).padStart(2, "0")}` });
  });

  it("zero-pads the label", () => {
    expect(isoWeek(new Date("2027-01-04T05:00:00Z")).label).toBe("2027-W01");
  });
});

describe("warsawDate", () => {
  it("rolls over to the next Warsaw day in winter", () => {
    expect(warsawDate("2026-11-05T23:30:00Z")).toBe("2026-11-06");
  });
  it("stays on the day just before the summer midnight", () => {
    expect(warsawDate("2026-07-05T21:59:00Z")).toBe("2026-07-05");
  });
});

describe("polishRange", () => {
  const fb = new Date("2026-11-13T05:00:00Z");
  it("prints one date", () => expect(polishRange(["2026-11-05"], fb)).toBe("5 listopada 2026"));
  it("prints the same day twice as one date", () =>
    expect(polishRange(["2026-11-05", "2026-11-05"], fb)).toBe("5 listopada 2026"));
  it("collapses one month", () => expect(polishRange(["2026-11-09", "2026-11-03"], fb)).toBe("3–9 listopada 2026"));
  it("spans months", () =>
    expect(polishRange(["2026-10-28", "2026-11-03"], fb)).toBe("28 października – 3 listopada 2026"));
  it("spans years", () =>
    expect(polishRange(["2026-12-29", "2027-01-02"], fb)).toBe("29 grudnia 2026 – 2 stycznia 2027"));
  it("falls back to the build date for an empty list", () => expect(polishRange([], fb)).toBe("13 listopada 2026"));
});
