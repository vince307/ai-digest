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
  tuesday: false,
};

const UNKNOWN_WINDOW = {
  freshness: "unknown",
  utilization: null,
  resetsAt: null,
  observedAt: null,
  ageMs: null,
  source: null,
} as const;

const render = (engine: EngineStatusResult, extra: Partial<Parameters<typeof DashboardView>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(DashboardView, {
      engine,
      runs: { state: "none" },
      usage: { state: "none" },
      plan: { state: "none", windows: { five_hour: UNKNOWN_WINDOW, seven_day: UNKNOWN_WINDOW } },
      scheduled: null,
      next: new Date("2026-11-27T05:00:00Z"),
      manualRun: createElement("span", null, "manual-slot"),
      ...extra,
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

const src = (name: string, state: "ok" | "failed" | "empty" | "never") => ({
  source: name,
  label: name,
  kind: "youtube" as const,
  state,
  since: null,
  lastCheckedAt: null,
  lastOkAt: null,
  reason: null,
});

describe("DashboardView problem sources (FR-017)", () => {
  it("lists only problem sources, failed before empty before never, and none of the OK ones", () => {
    const html = render({
      ...ok,
      sources: [src("okone", "ok"), src("neverone", "never"), src("emptyone", "empty"), src("failone", "failed")],
    });
    expect(html).toContain("Źródła z problemem");
    expect(html).not.toContain("okone");
    const at = (n: string) => html.indexOf(n);
    expect(at("failone")).toBeGreaterThan(-1);
    expect(at("failone")).toBeLessThan(at("emptyone"));
    expect(at("emptyone")).toBeLessThan(at("neverone"));
    expect(html).toContain('href="/sources"');
    expect(html).toContain("Wszystkie źródła");
  });

  it("caps the list at 5 and says how many more", () => {
    const sources = Array.from({ length: 7 }, (_, i) => src(`bad${i}`, "failed"));
    const html = render({ ...ok, sources });
    expect((html.match(/bad\d/g) ?? []).length).toBe(5);
    expect(html).toContain("i 2 więcej");
  });

  it("says all is well when no source has a problem, and the tile says it too", () => {
    const html = render({ ...ok, sources: [src("okone", "ok")] });
    expect(html).toContain("Wszystkie działają poprawnie");
    expect(html).not.toContain("okone");
    expect(html).toContain('href="/sources"');
  });

  it.each([["busy"], ["unavailable"]] as const)("a %s engine renders no problem card", (state) => {
    const engine: EngineStatusResult = state === "busy" ? { state } : { state, reason: "x" };
    expect(render(engine)).not.toContain("Źródła z problemem");
  });
});

const digest = (over: Partial<NonNullable<EngineStatus["lastDigest"]>>): EngineStatus["lastDigest"] => ({
  week: "2026-W49",
  edition: "2026-W49-2",
  slot: 2,
  builtAt: "2026-12-01T05:00:00Z",
  sentAt: "2026-12-01T05:10:00Z",
  send: { kind: "sent", at: "2026-12-01T05:10:00Z" },
  ...over,
});

describe("DashboardView editions", () => {
  it("shows W49 · wt and W49 · pt for an edition and plain W49 for a legacy week", () => {
    expect(render({ ...ok, lastDigest: digest({}) })).toContain(">W49 · wt<");
    expect(render({ ...ok, lastDigest: digest({ edition: "2026-W49-5", slot: 5 }) })).toContain(">W49 · pt<");
    const legacy = render({ ...ok, lastDigest: digest({ edition: null, slot: null }) });
    expect(legacy).toContain(">W49<");
    expect(legacy).not.toContain("W49 ·");
  });

  it("names the next slot in the detail: Friday by default, Tuesday when told", () => {
    expect(render(ok)).toContain("piątek 06:00 · pobieranie codziennie o 05:00");
    const tue = render(ok, { next: new Date("2026-12-01T05:00:00Z"), nextSlot: 2 });
    expect(tue).toContain("wtorek 06:00 · pobieranie codziennie o 05:00");
    expect(tue).not.toContain("piątek 06:00");
  });
});

describe("RunSummary digest slots", () => {
  const rec = (mode: "friday", startedAt: string) => ({
    mode,
    startedAt,
    endedAt: startedAt,
    exit: 0,
    alert: false,
    reasons: [],
    steps: [],
    appTag: null,
    stale: false,
  });
  const runs = (slots: Record<string, ReturnType<typeof rec>>) =>
    ({ state: "ok", runs: {}, slots }) as unknown as Parameters<typeof DashboardView>[0]["runs"];

  it("lists Wtorkowy only when a Tuesday record exists, and Piątkowy never shows it", () => {
    const none = render(ok, { runs: runs({ friday: rec("friday", "2026-11-27T05:00:00Z") }) });
    expect(none).not.toContain("Wtorkowy");
    expect(none).toContain("Piątkowy");
    const both = render(ok, {
      runs: runs({ friday: rec("friday", "2026-11-27T05:00:00Z"), tuesday: rec("friday", "2026-12-01T05:00:00Z") }),
    });
    expect(both).toContain("Wtorkowy");
    const onlyTue = render(ok, { runs: runs({ tuesday: rec("friday", "2026-12-01T05:00:00Z") }) });
    expect(onlyTue).toMatch(/Piątkowy<\/span><span[^>]*>Jeszcze nie uruchomiono/);
  });
});
