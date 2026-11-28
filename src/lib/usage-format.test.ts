import { describe, expect, it } from "vitest";
import {
  countCalls,
  formatTokens,
  formatUsd,
  plPlural,
  tokensOrDash,
  usdOrDash,
  formatAge,
  formatPercent,
} from "./usage-format";

describe("usage format", () => {
  it("groups tokens with no-break spaces", () => {
    expect(formatTokens(0)).toBe("0");
    expect(formatTokens(200000)).toBe("200 000");
    expect(formatTokens(1234567)).toBe("1 234 567");
  });

  it("writes the USD estimate with a decimal comma and four decimals below a cent", () => {
    expect(formatUsd(0.4236)).toBe("~0,42 USD");
    expect(formatUsd(0.0031)).toBe("~0,0031 USD");
    expect(formatUsd(0)).toBe("~0,00 USD");
  });

  it("an all-unmeasured group is the dash, never 0; a group with no calls is a real 0", () => {
    expect(tokensOrDash({ tokens: 0, calls: 2, unmeasured: 2 })).toBe("—");
    expect(usdOrDash({ costUsd: 0, calls: 2, unmeasured: 2 })).toBe("—");
    expect(tokensOrDash({ tokens: 0, calls: 0, unmeasured: 0 })).toBe("0");
    expect(tokensOrDash({ tokens: 500, calls: 2, unmeasured: 1 })).toBe("500");
  });
});

describe("plPlural / countCalls", () => {
  it("picks the Polish form by the count", () => {
    expect([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 104, 112].map(countCalls)).toEqual([
      "0 wywołań",
      "1 wywołanie",
      "2 wywołania",
      "4 wywołania",
      "5 wywołań",
      "11 wywołań",
      "12 wywołań",
      "14 wywołań",
      "21 wywołań",
      "22 wywołania",
      "25 wywołań",
      "104 wywołania",
      "112 wywołań",
    ]);
    expect(plPlural(3, "a", "b", "c")).toBe("b");
  });
});

describe("plan reading formatting", () => {
  it("formats percent and age", () => {
    expect(formatPercent(0.234)).toBe("23\u00a0%");
    expect(formatPercent(null)).toBe("—");
    expect(formatAge(5_000)).toBe("<1 min");
    expect(formatAge(12 * 60_000)).toBe("12 min");
    expect(formatAge(3 * 3_600_000)).toBe("3 h");
    expect(formatAge(72 * 3_600_000)).toBe("3 dni");
  });
});
