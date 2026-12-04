import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearReadOnlyHandles } from "@/core/db/read-only";
import { closeUsageDbs, recordCall } from "@/core/db/usage";
import type { ManualStatus } from "@/core/manual/status";
import { readUsageStatus, redactUsage } from "@/core/status/usage";
import type { PlanStatus } from "@/core/status/plan";
import { UsageCard } from "./usage-card";
import { toDemoWire, toWire } from "./manual-wire";

// The dashboard's two private seams: the usage figures (every USD amount) and the manual-run wire (the run's log).
const COST = "0.4242";
const LOG = "LOG-MARKER";
const NOW = new Date("2026-11-17T11:00:00.000Z");
let root: string;
let env: Record<string, string | undefined>;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "dashboard-demo-props-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ROOT: root };
  recordCall(
    env,
    {
      source: "chat",
      outcome: "ok",
      measured: "full",
      model: "m",
      input: 700,
      output: 300,
      cacheRead: 0,
      cacheCreation: 0,
      costUsd: Number(COST),
      numTurns: 1,
      durationMs: 1,
      isError: false,
      subtype: "success",
    },
    NOW,
  );
});
afterEach(() => {
  closeUsageDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

const unknownWin = {
  freshness: "unknown",
  utilization: null,
  resetsAt: null,
  observedAt: null,
  ageMs: null,
  source: null,
} as const;
const plan: PlanStatus = { state: "none", windows: { five_hour: unknownWin, seven_day: unknownWin } };
const manual: ManualStatus = {
  installed: true,
  scheduled: null,
  latest: {
    id: "1700000000-" + "a".repeat(32),
    kind: "fetch",
    outcome: "done",
    reason: null,
    requested: NOW,
    started: NOW,
    ended: NOW,
    exit: 0,
    log: `fetch ok\n${LOG} /home/owner/secret.txt`,
  },
};

describe("the usage figures for a demo visitor", () => {
  it("the owner's status and card carry the amount (so the demo test proves something)", () => {
    const usage = readUsageStatus(env, NOW);
    expect(JSON.stringify(usage)).toContain(COST);
    expect(renderToStaticMarkup(createElement(UsageCard, { usage, plan }))).toMatch(/0,42\s*USD/);
  });

  it("the serialised redacted status holds no amount and no cost field", () => {
    const demo = redactUsage(readUsageStatus(env, NOW));
    const json = JSON.stringify(demo);
    expect(json).not.toContain(COST);
    expect(json).not.toMatch(/costUsd|digestCostUsd|allAttempts/);
    expect(demo.state).toBe("ok");
    if (demo.state === "ok") expect(demo.today).toMatchObject({ tokens: 1000, calls: 1 });
  });

  it("the demo card shows tokens and plan figures but no USD clause and no USD note", () => {
    const html = renderToStaticMarkup(
      createElement(UsageCard, { usage: redactUsage(readUsageStatus(env, NOW)), plan }),
    );
    expect(html).not.toContain("0,42");
    expect(html).not.toContain("USD");
    expect(html).not.toContain("równowartość ceny API");
    expect(html).toContain("Zużycie Claude");
  });

  it("every non-ok state is redacted to the same non-ok state", () => {
    for (const state of ["none", "busy", "unavailable"] as const)
      expect(redactUsage({ state })).toEqual({ state, demo: true });
  });
});

describe("the manual-run wire for a demo visitor", () => {
  it("the owner's wire carries the log (so the demo test proves something)", () => {
    expect(JSON.stringify(toWire(manual))).toContain(LOG);
  });

  it("the demo wire has no log text and keeps the run's outcome", () => {
    const wire = toDemoWire(manual);
    expect(JSON.stringify(wire)).not.toContain(LOG);
    expect(JSON.stringify(wire)).not.toContain("secret.txt");
    expect(wire.latest).toMatchObject({ kind: "fetch", outcome: "done", log: null });
  });
});

describe("the demo tile (FR-033)", () => {
  it("counts new contacts for the owner and is absent for a demo visitor", async () => {
    const { closeDemoDbs, consumeToken, openDemoWriter, requestLink } = await import("@/core/db/demo");
    const { demoCounts } = await import("@/core/demo/operations");
    const { DemoTile, demoTileFor, demoTileProps } = await import("./demo-tile");
    const { DashboardView } = await import("./dashboard-view");
    expect(demoTileProps(demoCounts(env))).toEqual({ state: "ok", new7d: 0 });
    expect(demoTileFor(env, "owner", NOW)).toEqual({ state: "ok", new7d: 0 });
    const db = openDemoWriter(env);
    const r = requestLink(db, "lead@firma.test", NOW);
    if (!r.ok) throw new Error("seed");
    consumeToken(db, r.token, NOW);
    const tile = demoTileProps(demoCounts(env, { now: () => NOW }));
    expect(tile).toEqual({ state: "ok", new7d: 1 });
    expect(renderToStaticMarkup(createElement(DemoTile, { tile }))).toContain("Demo: nowych w 7 dni");
    expect(demoTileFor(env, "owner", NOW)).toEqual({ state: "ok", new7d: 1 });
    // the page's builder gives a demo visitor (or a guest) no tile props at all, so the count is nowhere in their payload
    expect(demoTileFor(env, "demo", NOW)).toBeNull();
    expect(demoTileFor(env, "guest", NOW)).toBeNull();
    expect(demoTileProps({ state: "unavailable", contacts: 0, new7d: 0, sessions: 0 })).toEqual({
      state: "unavailable",
    });

    const base = {
      engine: { state: "unavailable" },
      runs: { state: "unavailable" },
      usage: { state: "none" },
      plan,
      scheduled: null,
      next: NOW,
      manualRun: null,
    } as never;
    const owner = renderToStaticMarkup(createElement(DashboardView, { ...(base as object), demoTile: tile } as never));
    const demo = renderToStaticMarkup(createElement(DashboardView, { ...(base as object), demoTile: null } as never));
    expect(owner).toContain("data-demo-tile");
    expect(demo).not.toContain("data-demo-tile");
    expect(demo).not.toContain("Demo: nowych");
    closeDemoDbs();
  });
});
