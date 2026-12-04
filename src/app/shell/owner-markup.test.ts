import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The owner's output is byte-identical to the one before the demo role (demo-account phase 4): the snapshots were written
// against the code of the commit before it, one form or card per page.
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
vi.mock("@/app/dashboard/manual-actions", () => ({ startManualRun: noop }));

const { FiltersForm } = await import("@/app/settings/filters-form");
const { PoolForm } = await import("@/app/settings/pool-form");
const { AddSourceForm } = await import("@/app/sources/add-source-form");
const { InviteForm } = await import("@/app/guests/invite-form");
const { GuestActions } = await import("@/app/guests/guest-actions");
const { ManualRun } = await import("@/app/dashboard/manual-run");
const { UsageCard } = await import("@/app/dashboard/usage-card");
const { SubscribersSection } = await import("@/app/settings/subscribers-section");

const unknownWin = {
  freshness: "unknown",
  utilization: null,
  resetsAt: null,
  observedAt: null,
  ageMs: null,
  source: null,
} as const;
const fig = { tokens: 1500, costUsd: 0.5, calls: 2, unmeasured: 0 };

describe("the owner's markup", () => {
  const cases: [string, () => string][] = [
    [
      "settings filters form",
      () =>
        renderToStaticMarkup(
          createElement(FiltersForm, {
            filters: {
              state: "ok",
              minDurationSec: 240,
              maxAgeDays: 14,
              bounds: { minDurationSec: [1, 3600], maxAgeDays: [1, 60] },
            },
          }),
        ),
    ],
    [
      "settings pool form",
      () =>
        renderToStaticMarkup(
          createElement(PoolForm, {
            pool: {
              state: "ok",
              thread: 200000,
              day: 1000000,
              source: "default",
              bounds: { thread: [10000, 5000000], day: [50000, 50000000] },
              today: { tokens: 10, costUsd: 0.4242, calls: 1, unmeasured: 0 },
            },
          }),
        ),
    ],
    [
      "settings subscribers",
      () =>
        renderToStaticMarkup(
          createElement(SubscribersSection, { view: { state: "ok", confirmed: 3, pending: 1, limit: 50 } }),
        ),
    ],
    ["sources add form", () => renderToStaticMarkup(createElement(AddSourceForm))],
    ["guests invite form", () => renderToStaticMarkup(createElement(InviteForm))],
    [
      "guests row actions",
      () => renderToStaticMarkup(createElement(GuestActions, { id: 1, label: "a@b.c", actions: ["disable"] })),
    ],
    [
      "dashboard manual run",
      () =>
        renderToStaticMarkup(createElement(ManualRun, { initial: { installed: true, latest: null, scheduled: null } })),
    ],
    [
      "dashboard usage card",
      () =>
        renderToStaticMarkup(
          createElement(UsageCard, {
            usage: {
              state: "ok",
              today: { ...fig, pool: 1000000 },
              lastRun: { ...fig, failed: 1 },
              week: { label: "2026-W47", digestCostUsd: 1.2, summaries: 3, items: 4, known: 3, allAttempts: fig },
              bySource: [{ source: "chat", totals: fig }],
            },
            plan: { state: "none", windows: { five_hour: unknownWin, seven_day: unknownWin } },
          }),
        ),
    ],
  ];
  it.each(cases)("%s is unchanged", (_name, render) => {
    expect(render()).toMatchSnapshot();
  });
});
