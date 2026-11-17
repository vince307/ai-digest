import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { UsageStatus } from "../../core/status/usage";
import { UsageCard } from "./usage-card";

const fig = (o: Partial<{ tokens: number; costUsd: number; calls: number; unmeasured: number }> = {}) => ({
  tokens: 1500,
  costUsd: 0.5,
  calls: 2,
  unmeasured: 0,
  ...o,
});
const ok = (over: Partial<Extract<UsageStatus, { state: "ok" }>> = {}): UsageStatus => ({
  state: "ok",
  today: { ...fig(), pool: 1_000_000 },
  lastRun: { ...fig({ tokens: 300, costUsd: 0.3 }), failed: 1 },
  week: { label: "2026-W47", digestCostUsd: 1.2, summaries: 3, items: 4, allAttempts: fig({ costUsd: 1.5 }) },
  bySource: [{ source: "chat", totals: fig() }],
  ...over,
});
const render = (u: UsageStatus) => renderToStaticMarkup(createElement(UsageCard, { usage: u }));

describe("UsageCard", () => {
  it("shows today, last night, the week and the sources, with the not-a-bill note and the no-model sentence", () => {
    const html = render(ok());
    expect(html).toContain("Zużycie Claude");
    expect(html).toContain("1 500 / 1 000 000");
    expect(html).toContain("ostatnia udana próba, 3/4 streszczeń");
    expect(html).toContain("wszystkie próby ~1,50 USD");
    expect(html).toContain("1 nieudanych");
    expect(html).toContain("rozmowy");
    expect(html).toContain("nie rachunek");
    expect(html).toContain("nie wywołują modelu");
  });

  it("an unknown week cost is the dash, never ~0,00", () => {
    const html = render(
      ok({ week: { label: "2026-W47", digestCostUsd: null, summaries: 0, items: 0, allAttempts: null } }),
    );
    expect(html).not.toContain("~0,00");
    expect(html).toContain("—");
  });

  it("none, busy and unavailable are one muted tile and keep the notes", () => {
    for (const state of ["none", "busy", "unavailable"] as const) {
      const html = render({ state });
      expect(html).toContain("Zużycie Claude");
      expect(html).toContain("nie wywołują modelu");
      expect(html).toContain("nie rachunek");
    }
    expect(render({ state: "unavailable" })).toContain("Niedostępne");
  });
});
