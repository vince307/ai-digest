import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const noop = async () => null;
vi.mock("@/app/settings/actions", () => ({
  saveFiltersAction: noop,
  setModelAction: noop,
  savePoolAction: noop,
  removeSubscriberAction: noop,
}));
vi.mock("@/app/sources/actions", () => ({ addSourceAction: noop, removeSourceAction: noop }));
vi.mock("@/app/guests/actions", () => ({
  inviteGuestAction: noop,
  reinviteGuestAction: noop,
  disableGuestAction: noop,
  enableGuestAction: noop,
  removeGuestAction: noop,
}));

const { DemoSettingsSections } = await import("@/app/settings/demo-sections");
const { GuestsView } = await import("@/app/guests/guests-view");
const { guestsProps } = await import("@/app/guests/guests-props");
const { SourcesView } = await import("@/app/sources/sources-view");

const controls = (html: string) =>
  (html.match(/<(?:button|input|select|textarea)\b[^>]*>/g) ?? []).filter((t) => !/type="hidden"/.test(t));

const view = {
  demo: true as const,
  filters: {
    state: "ok" as const,
    minDurationSec: 240,
    maxAgeDays: 14,
    bounds: { minDurationSec: [1, 3600] as [number, number], maxAgeDays: [1, 60] as [number, number] },
  },
  model: {
    state: "ok" as const,
    current: "claude-sonnet-5-5",
    source: "image" as const,
    options: [{ id: "claude-sonnet-5-5", isDefault: true }],
  },
  pool: {
    state: "ok" as const,
    thread: 200000,
    day: 1000000,
    source: "default" as const,
    bounds: { thread: [10000, 5000000] as [number, number], day: [50000, 50000000] as [number, number] },
    today: { tokens: 10, calls: 1, unmeasured: 0 },
  },
  recipients: { examples: ["odbiorca@przyklad.pl", "zespol@przyklad.pl"], max: 10, testCap: 3 },
  prompts: [
    {
      kind: "summarise" as const,
      model: "m",
      source: "default" as const,
      versionCount: 0,
      lastSavedAt: null,
      maxChars: 32000,
    },
    {
      kind: "summarise-post" as const,
      model: "m",
      source: "saved" as const,
      versionCount: 2,
      lastSavedAt: "17 lis",
      maxChars: 32000,
    },
  ],
  subscribers: { state: "ok" as const, confirmed: 3, pending: 1, limit: 50 },
};

describe("the settings page for a demo visitor", () => {
  const html = renderToStaticMarkup(createElement(DemoSettingsSections, { view }));

  it("renders every section with every control disabled and no action bound", () => {
    expect(controls(html).length).toBeGreaterThan(8);
    for (const tag of controls(html)) expect(tag).toContain("disabled");
    expect(html).not.toContain("javascript:throw");
  });

  it("marks the recipients as examples, describes the prompts and says where editing lives", () => {
    expect(html.match(/przykład/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain("odbiorca@przyklad.pl");
    expect(html).toContain("dostępne we własnej instancji");
    expect(html).toContain("W demo tylko podgląd");
    expect(html).toContain("Potwierdzeni");
  });

  it("has no prompt editor field and no preview stream control", () => {
    expect(html).not.toContain('name="text"');
    expect(html).not.toContain("Zatrzymaj");
    expect(html).not.toContain("Cofnij zmiany");
  });
});

describe("the guests and sources views for a demo visitor", () => {
  it("guests: example rows marked „przykład”, disabled actions and a disabled invite form", () => {
    const html = renderToStaticMarkup(
      createElement(GuestsView, { list: guestsProps({}, new Date(), "demo"), readOnly: true }),
    );
    expect(html).toContain("gosc@przyklad.pl");
    expect(html.match(/przykład/g)?.length).toBeGreaterThanOrEqual(2);
    for (const tag of controls(html)) expect(tag).toContain("disabled");
    expect(html).not.toContain("javascript:throw");
    expect(html).toContain("W demo tylko podgląd");
  });

  it("sources: every „Usuń” and the add form are disabled", () => {
    const list = {
      statesKnown: true,
      channelsEnabled: true,
      sources: [{ source: "@a", label: "A", kind: "channel", state: "ok", detail: null }],
    };
    const html = renderToStaticMarkup(createElement(SourcesView, { list: list as never, readOnly: true }));
    expect(html).toContain("Usuń");
    for (const tag of controls(html)) expect(tag).toContain("disabled");
    expect(html).toContain("W demo tylko podgląd");
  });
});
