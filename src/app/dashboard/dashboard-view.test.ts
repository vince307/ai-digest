import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { EngineStatus, EngineStatusResult } from "../../core/status/dashboard";
import { DashboardView } from "./dashboard-view";

const ok: EngineStatus = {
  state: "ok",
  sources: [],
  waiting: { videos: 0, exhausted: 0, forSummary: 0, noTranscript: 0, posts: 0, postsExhausted: 0, postsDeferred: 0 },
  counts: { watch: 2, skim: 1, skip: 0, withoutVerdict: 0, total: 3, invalid: 0 },
  held: { total: 0, oldest: null },
  lastDigest: null,
};

const UNKNOWN_WINDOW = {
  freshness: "unknown",
  utilization: null,
  resetsAt: null,
  observedAt: null,
  ageMs: null,
  source: null,
} as const;

const render = (engine: EngineStatusResult) =>
  renderToStaticMarkup(
    createElement(DashboardView, {
      engine,
      runs: { state: "none" },
      usage: { state: "none" },
      plan: { state: "none", windows: { five_hour: UNKNOWN_WINDOW, seven_day: UNKNOWN_WINDOW } },
      scheduled: null,
      next: new Date("2026-11-27T05:00:00Z"),
      manualRun: createElement("span", null, "manual-slot"),
    }),
  );

describe("DashboardView degraded engine", () => {
  it.each([
    ["busy", "Silnik pracuje", "Silnik właśnie pracuje"],
    ["unavailable", "Niedostępne", "Stan jest niedostępny"],
  ] as const)(
    "a %s engine shows three dash tiles with the placeholder and the engine card, never a 0",
    (state, detail, title) => {
      const engine: EngineStatusResult = state === "busy" ? { state } : { state, reason: "x" };
      const html = render(engine);
      for (const label of ["Do następnego digestu", "Ostatni digest", "Aktywne źródła"]) expect(html).toContain(label);
      expect(html.match(new RegExp(`>—<`, "g"))?.length ?? 0).toBeGreaterThanOrEqual(3);
      expect(html.split(detail).length - 1).toBeGreaterThanOrEqual(3);
      expect(html).not.toContain(">0<");
      expect(html).toContain(title);
      expect(html).toContain("manual-slot");
    },
  );

  it("a readable engine shows the counts and no engine-state card", () => {
    const html = render(ok);
    expect(html).toContain(">3<");
    expect(html).toContain("2 warto obejrzeć");
    expect(html).not.toContain("Stan jest niedostępny");
    expect(html).not.toContain("Silnik właśnie pracuje");
  });
});
