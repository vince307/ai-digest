import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The leaves import Server Action modules (stores, session); the render tests need none of them.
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
vi.mock("@/app/dashboard/manual-actions", () => ({ startManualRun: async () => ({ ok: false, reason: "io" }) }));

const { AddSourceForm } = await import("@/app/sources/add-source-form");
const { InviteForm } = await import("@/app/guests/invite-form");
const { GuestActions } = await import("@/app/guests/guest-actions");
const { FiltersForm } = await import("@/app/settings/filters-form");
const { ModelForm } = await import("@/app/settings/model-form");
const { PoolForm } = await import("@/app/settings/pool-form");
const { RemoveSubscriber } = await import("@/app/settings/remove-subscriber");
const { ManualRun } = await import("@/app/dashboard/manual-run");
const { ReadOnlyNote, DisabledDelete } = await import("@/components/reading-desk/read-only-note");
const { DemoStrip } = await import("@/components/reading-desk/demo-strip");

const html = (el: ReactElement) => renderToStaticMarkup(el);
const NOTE = "W demo tylko podgląd";
/** React renders a bound function action as this placeholder; a leaf that binds no action never prints it. */
const BOUND = "javascript:throw";

const filters = {
  state: "ok" as const,
  minDurationSec: 240,
  maxAgeDays: 14,
  bounds: { minDurationSec: [1, 3600] as [number, number], maxAgeDays: [1, 60] as [number, number] },
};
const model = {
  state: "ok" as const,
  current: "claude-sonnet-5-5",
  source: "image" as const,
  options: [{ id: "claude-sonnet-5-5", isDefault: true }],
};
const pool = {
  state: "ok" as const,
  thread: 200000,
  day: 1000000,
  source: "default" as const,
  bounds: { thread: [10000, 5000000] as [number, number], day: [50000, 50000000] as [number, number] },
  today: { tokens: 10, calls: 1, unmeasured: 0 },
};
const wire = { installed: true, latest: null, scheduled: null };

const leaves: [string, (readOnly?: boolean) => ReactElement][] = [
  ["AddSourceForm", (r) => createElement(AddSourceForm, { readOnly: r })],
  ["InviteForm", (r) => createElement(InviteForm, { readOnly: r })],
  ["FiltersForm", (r) => createElement(FiltersForm, { filters, readOnly: r })],
  ["ModelForm", (r) => createElement(ModelForm, { model, readOnly: r })],
  ["PoolForm", (r) => createElement(PoolForm, { pool, readOnly: r })],
  ["RemoveSubscriber", (r) => createElement(RemoveSubscriber, { readOnly: r })],
  ["ManualRun", (r) => createElement(ManualRun, { initial: wire, readOnly: r })],
  ["GuestActions", (r) => createElement(GuestActions, { id: 1, label: "x", actions: ["disable"], readOnly: r })],
];

describe.each(leaves)("%s as a read-only leaf", (_name, make) => {
  const demo = html(make(true));
  const owner = html(make());

  it("shows its controls disabled, binds no action and carries no live submit", () => {
    expect(demo).toContain("disabled");
    expect(demo).not.toContain(BOUND);
    // No enabled button or field survives: every <button …> and <input …> (but the hidden ones) is disabled.
    for (const tag of demo.match(/<(?:button|input|select|textarea)\b[^>]*>/g) ?? []) {
      if (/type="hidden"/.test(tag)) continue;
      expect(tag).toContain("disabled");
    }
  });

  it("has the owner variant unchanged by the prop (readOnly false equals no prop)", () => {
    expect(html(make(false))).toBe(owner);
    expect(owner).not.toContain(NOTE);
  });

  it("proves the action check: the owner's form leaves do bind their action", () => {
    if (["AddSourceForm", "InviteForm", "FiltersForm", "ModelForm", "PoolForm"].includes(_name))
      expect(owner).toContain(BOUND);
  });
});

describe("the read-only caption", () => {
  it.each(leaves.filter(([n]) => n !== "GuestActions"))("%s says „W demo tylko podgląd”", (_n, make) => {
    expect(html(make(true))).toContain(NOTE);
  });

  it("is a server-rendered note and an inert „Usuń” with no dialog", () => {
    expect(html(createElement(ReadOnlyNote))).toContain(NOTE);
    const del = html(createElement(DisabledDelete));
    expect(del).toContain("disabled");
    expect(del).toContain("Usuń");
  });
});

describe("the demo strip", () => {
  it("names the mode and says what is removed", () => {
    const strip = html(createElement(DemoStrip));
    expect(strip).toContain("DEMO · TYLKO PODGLĄD");
    expect(strip).toContain("bez adresów, kwot i treści promptów");
  });
});
