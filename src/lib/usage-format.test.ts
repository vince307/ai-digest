import { describe, expect, it } from "vitest";
import { formatTokens, formatUsd, tokensOrDash, usdOrDash } from "./usage-format";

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
