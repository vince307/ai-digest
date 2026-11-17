import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { costText, meterText, METER_UNAVAILABLE, UsageMeter } from "./usage-meter";

const render = (usage: Parameters<typeof UsageMeter>[0]["usage"]) =>
  renderToStaticMarkup(createElement(UsageMeter, { usage }));

describe("UsageMeter", () => {
  it("shows the thread and the day against their pools, and the USD line carries the not-a-bill note", () => {
    const html = render({
      thread: { tokens: 12_400, pool: 200_000 },
      day: { tokens: 50_000, pool: 1_000_000 },
      costUsd: 0.4,
    });
    expect(html).toContain("12 400 / 200 000");
    expect(html).toContain("50 000 / 1 000 000");
    expect(html).toContain("~0,40 USD (równowartość ceny API, subskrypcja nie nalicza opłat za wywołanie)");
  });

  it("an unknown count is „—”, never 0, for the tokens and the USD figure", () => {
    expect(meterText({ tokens: null, pool: 200_000 })).toBe("— / 200 000");
    const html = render({
      thread: { tokens: null, pool: 200_000 },
      day: { tokens: null, pool: 1_000_000 },
      costUsd: null,
    });
    expect(html).toContain("— / 200 000");
    expect(html).not.toMatch(/>0 \/|0 \/ 200/);
    expect(costText(null)).toMatch(/^— \(równowartość/);
    // a real zero stays a zero
    expect(meterText({ tokens: 0, pool: 10 })).toBe("0 / 10");
  });

  it("no open thread: only the day line; a store fault: „niedostępne”", () => {
    expect(render({ thread: null, day: { tokens: 1, pool: 2 }, costUsd: 0 })).not.toContain("Ta rozmowa");
    expect(render("unavailable")).toContain(METER_UNAVAILABLE);
  });
});
