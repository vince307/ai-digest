import { describe, expect, it } from "vitest";
import { REASONS } from "../../../deploy/manual-fixtures";
import type { Outcome } from "../../core/manual/status";
import {
  actionsDisabled,
  isNonTerminal,
  REASON_COPY,
  runLine,
  scheduledLine,
  type WireRun,
  type WireStatus,
} from "./manual-copy";

const run = (outcome: Outcome, over: Partial<WireRun> = {}): WireRun => ({
  id: "1700000000-0123456789abcdef0123456789abcdef",
  kind: "fetch",
  outcome,
  reason: null,
  at: "8 lis, 07:02",
  log: null,
  ...over,
});
const status = (latest: WireRun | null, over: Partial<WireStatus> = {}): WireStatus => ({
  installed: true,
  latest,
  scheduled: null,
  ...over,
});

describe("copy map", () => {
  it("has plain Polish copy for every reason of the shared fixtures (no raw token)", () => {
    for (const r of REASONS) {
      expect(REASON_COPY[r], r).toBeTruthy();
      expect(REASON_COPY[r], r).not.toBe(r);
      expect(REASON_COPY[r], r).not.toMatch(/-/);
    }
    expect(Object.keys(REASON_COPY).sort()).toEqual([...REASONS].sort());
  });

  it("words every outcome", () => {
    expect(runLine(run("pending"))).toBe("Czeka na serwer");
    expect(runLine(run("not_picked_up"))).toBe("Serwer nie podjął żądania.");
    expect(runLine(run("running"))).toBe("W toku");
    expect(runLine(run("unknown"))).toBe("Stan nieznany");
    expect(runLine(run("done"))).toBe("Zakończono · 8 lis, 07:02");
    expect(runLine(run("partial"))).toBe("Częściowo · 8 lis, 07:02");
    expect(runLine(run("failed"))).toBe("Błąd · 8 lis, 07:02");
    expect(runLine(run("refused", { reason: "schedule-soon" }))).toBe(
      "Odmówiono: za chwilę rusza przebieg z harmonogramu",
    );
    expect(runLine(null)).toBeNull();
  });

  it("shows the queue after a click while the newest run is an older one", () => {
    expect(runLine(run("done"), "1800000000-ffffffffffffffffffffffffffffffff")).toBe("Czeka na serwer");
    expect(runLine(null, "1800000000-ffffffffffffffffffffffffffffffff")).toBe("Czeka na serwer");
  });

  it("names the scheduled run", () => {
    expect(scheduledLine("daily", "07:00")).toBe("Trwa: Dzienny od 07:00");
    expect(scheduledLine("backup", "03:30")).toBe("Trwa: Kopia od 03:30");
    expect(scheduledLine("zzz", "07:00")).toBe("Trwa: przebieg z harmonogramu od 07:00");
  });
});

describe("actionsDisabled", () => {
  it.each(["pending", "not_picked_up", "running"] as const)("is true for %s", (o) => {
    expect(actionsDisabled(status(run(o)))).toBe(true);
  });
  it("is true for a fresh scheduled run and when not installed", () => {
    expect(actionsDisabled(status(null, { scheduled: { mode: "daily", at: "07:00" } }))).toBe(true);
    expect(actionsDisabled(status(null, { installed: false }))).toBe(true);
  });
  it.each(["done", "partial", "failed", "refused", "unknown"] as const)("is false for %s and idle", (o) => {
    expect(actionsDisabled(status(run(o)))).toBe(false);
    expect(actionsDisabled(status(null))).toBe(false);
  });
});

describe("isNonTerminal", () => {
  it("polls while queued, running, scheduled or waiting for the started id", () => {
    expect(isNonTerminal(status(run("running")), null)).toBe(true);
    expect(isNonTerminal(status(run("pending")), null)).toBe(true);
    expect(isNonTerminal(status(null, { scheduled: { mode: "daily", at: "x" } }), null)).toBe(true);
    expect(isNonTerminal(status(run("done")), "1800000000-ffffffffffffffffffffffffffffffff")).toBe(true);
  });
  it("stops on a terminal state of the started run", () => {
    expect(isNonTerminal(status(run("done")), run("done").id)).toBe(false);
    expect(isNonTerminal(status(run("not_picked_up")), null)).toBe(false);
  });
});
