import { describe, expect, it } from "vitest";
import { decideByLength, isTooOld, parseIsoDuration } from "./filter";

const NOW = new Date("2026-11-07T06:00:00Z");

describe("parseIsoDuration", () => {
  it.each([
    ["PT15M33S", 933],
    ["PT1H", 3600],
    ["P1DT2H3M4S", 93784],
    ["P0D", 0],
    ["PT0S", 0],
  ])("%s is %i seconds", (value, seconds) => {
    expect(parseIsoDuration(value)).toBe(seconds);
  });

  it.each(["15:33", "P", "PT", ""])("%j is null", (value) => {
    expect(parseIsoDuration(value)).toBeNull();
  });
});

describe("isTooOld", () => {
  it("exactly at the age limit is not too old", () => {
    expect(isTooOld("2026-10-28T06:00:00Z", NOW, 10)).toBe(false);
  });
  it("one second older than the limit is too old", () => {
    expect(isTooOld("2026-10-28T05:59:59Z", NOW, 10)).toBe(true);
  });
  it("a future publish date is not too old", () => {
    expect(isTooOld("2026-11-09T06:00:00Z", NOW, 10)).toBe(false);
  });
});

describe("isTooOld with an unparseable date", () => {
  it("throws an error naming the value instead of answering", () => {
    expect(() => isTooOld("not-a-date", NOW, 10)).toThrow(/not-a-date/);
  });
});

describe("decideByLength", () => {
  it("exactly the minimum is accepted", () => {
    expect(decideByLength({ seconds: 180 }, 180)).toBe("accepted");
  });
  it("one second short is too_short", () => {
    expect(decideByLength({ seconds: 179 }, 180)).toBe("too_short");
  });
  it("zero length counts as unknown", () => {
    expect(decideByLength({ seconds: 0 }, 180)).toBe("pending");
  });
  it("unknown length stays pending", () => {
    expect(decideByLength("unknown", 180)).toBe("pending");
  });
  it("a long video is accepted", () => {
    expect(decideByLength({ seconds: 600 }, 180)).toBe("accepted");
  });
});
