import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlanStatus, PlanWindowView } from "../../core/status/plan";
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
  week: { label: "2026-W47", digestCostUsd: 1.2, summaries: 3, items: 4, known: 3, allAttempts: fig({ costUsd: 1.5 }) },
  bySource: [{ source: "chat", totals: fig() }],
  ...over,
});
const unknownWin: PlanWindowView = {
  freshness: "unknown",
  utilization: null,
  resetsAt: null,
  observedAt: null,
  ageMs: null,
  source: null,
};
const win = (o: Partial<PlanWindowView>): PlanWindowView => ({
  freshness: "fresh",
  utilization: 0.234,
  resetsAt: new Date("2026-11-27T20:50:00Z"),
  observedAt: new Date("2026-11-27T19:00:00Z"),
  ageMs: 12 * 60_000,
  source: "chat",
  ...o,
});
const noPlan: PlanStatus = { state: "none", windows: { five_hour: unknownWin, seven_day: unknownWin } };
const render = (u: UsageStatus, plan: PlanStatus = noPlan) =>
  renderToStaticMarkup(createElement(UsageCard, { usage: u, plan }));
const tile = (html: string, window: string) =>
  html.match(new RegExp(`<div data-plan-window="${window}"[^>]*>.*?</div></div>`))?.[0] ?? "";
const planOk = (five: Partial<PlanWindowView>, seven: Partial<PlanWindowView> = {}): PlanStatus => ({
  state: "ok",
  windows: { five_hour: win(five), seven_day: win({ utilization: 0.17, ...seven }) },
});

describe("UsageCard", () => {
  it("shows today, last night, the week and the sources, with the not-a-bill note and the no-model sentence", () => {
    const html = render(ok());
    expect(html).toContain("Zużycie Claude");
    expect(html).toContain("1 500 / 1 000 000");
    expect(html).toContain("ostatnia udana próba, 3/4 streszczeń");
    expect(html).toContain("wszystkie próby ~1,50 USD");
    expect(html).toContain("2 wywołania, 1 nieudane");
    expect(html).toContain("rozmowy");
    expect(html).toContain("nie rachunek");
    expect(html).toContain("nie wywołują modelu");
  });

  it("counts calls with the Polish plural forms (visual gate: „3 wywołań”, „1 nieudanych” were wrong)", () => {
    const detail = (calls: number, failed: number) =>
      render(ok({ lastRun: { ...fig({ calls, unmeasured: 0 }), failed } }));
    expect(detail(1, 1)).toContain("1 wywołanie, 1 nieudane");
    expect(detail(3, 2)).toContain("3 wywołania, 2 nieudane");
    expect(detail(5, 5)).toContain("5 wywołań, 5 nieudanych");
    expect(detail(12, 12)).toContain("12 wywołań, 12 nieudanych");
    expect(detail(22, 22)).toContain("22 wywołania, 22 nieudane");
    expect(render(ok({ bySource: [{ source: "chat", totals: fig({ calls: 3, unmeasured: 1 }) }] }))).toContain(
      "3 wywołania, 1 bez pomiaru",
    );
  });

  it("an unknown week cost is the dash, never ~0,00", () => {
    const html = render(
      ok({ week: { label: "2026-W47", digestCostUsd: null, summaries: 0, items: 0, known: 0, allAttempts: null } }),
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

  it("a fresh plan reading shows the rounded percent, its age and the Warsaw reset time (7 d with the weekday)", () => {
    for (const html of [render(ok(), planOk({})), render({ state: "none" }, planOk({}))]) {
      const five = tile(html, "five_hour");
      expect(five).toContain('data-plan-freshness="fresh"');
      expect(five).toContain("Plan: okno 5 h");
      expect(five).toContain("23\u00a0%");
      expect(five).toContain("odczyt sprzed 12 min · reset 21:50");
      const seven = tile(html, "seven_day");
      expect(seven).toContain("Plan: okno 7 dni");
      expect(seven).toContain("17\u00a0%");
      expect(seven).toContain("· reset pt 21:50");
      expect(html).toContain("zmienia plan bez śladu tutaj");
    }
  });

  it("a stale reading keeps the value, says so and is muted", () => {
    const html = render(ok(), planOk({ freshness: "stale", ageMs: 3 * 3_600_000 }));
    const five = tile(html, "five_hour");
    expect(five).toContain('data-plan-freshness="stale"');
    expect(five).toContain("23\u00a0%");
    expect(five).toContain("nieaktualny odczyt sprzed 3 h · reset 21:50");
    expect(five).toContain("text-text-muted");
  });

  it("an unknown reading is the dash and „brak odczytu” in the ok branch and in every placeholder branch", () => {
    const htmls = [render(ok()), ...(["none", "busy", "unavailable"] as const).map((state) => render({ state }))];
    for (const html of htmls) {
      for (const w of ["five_hour", "seven_day"]) {
        const t = tile(html, w);
        expect(t).toContain(`data-plan-freshness="unknown"`);
        expect(t).toContain("—");
        expect(t).toContain("brak odczytu");
      }
    }
  });

  it("the week tile names the known-cost count only when it is lower than the summaries", () => {
    const week = (known: number) => ({
      label: "2026-W47",
      digestCostUsd: 1.2,
      summaries: 3,
      items: 4,
      known,
      allAttempts: fig({ costUsd: 1.5 }),
    });
    expect(render(ok({ week: week(2) }))).toContain("3/4 streszczeń, koszt znany dla 2");
    expect(render(ok({ week: week(3) }))).not.toContain("koszt znany dla");
  });
});

describe("UsageCard plan store states", () => {
  const stored = (state: PlanStatus["state"]): PlanStatus => ({
    state,
    windows: { five_hour: unknownWin, seven_day: unknownWin },
  });

  it("busy says the engine is working and unavailable says unavailable, on both tiles, with data-plan-store", () => {
    const busy = render(ok(), stored("busy"));
    const gone = render(ok(), stored("unavailable"));
    for (const w of ["five_hour", "seven_day"]) {
      expect(tile(busy, w)).toContain("Silnik pracuje");
      expect(tile(busy, w)).not.toContain("brak odczytu");
      expect(tile(gone, w)).toContain("Niedostępne");
      expect(tile(gone, w)).not.toContain("brak odczytu");
    }
    expect(busy).toContain('data-plan-store="busy"');
    expect(gone).toContain('data-plan-store="unavailable"');
  });

  it("none keeps brak odczytu and ok carries data-plan-store=ok", () => {
    const none = render(ok(), stored("none"));
    expect(tile(none, "five_hour")).toContain("brak odczytu");
    expect(none).toContain('data-plan-store="none"');
    expect(render(ok(), planOk({}))).toContain('data-plan-store="ok"');
  });

  it("a non-ok usage store still shows the plan store state", () => {
    expect(tile(render({ state: "busy" } as UsageStatus, stored("busy")), "five_hour")).toContain("Silnik pracuje");
  });
});
