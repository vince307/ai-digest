import { beforeEach, describe, expect, it, vi } from "vitest";

// OB-436: the „Silnik pracuje” / „Niedostępne” states of the demo tile leave one journal line (pattern `subscribersView`).
const counts = vi.hoisted(() => vi.fn());
vi.mock("../../core/demo/operations", () => ({ demoCounts: counts }));
const { demoTileFor } = await import("./demo-tile");

const NOW = new Date("2026-12-06T10:00:00.000Z");
const ZERO = { contacts: 0, new7d: 0, sessions: 0 };
let lines: string[];
const log = () => ({ logError: (l: string) => lines.push(l) });

beforeEach(() => {
  lines = [];
  counts.mockReset();
});

describe("demoTileFor journal line", () => {
  it.each(["busy", "unavailable"] as const)(
    "owner + %s: the tile degrades and one demo_db=%s line is logged",
    (state) => {
      counts.mockReturnValue({ state, ...ZERO });
      expect(demoTileFor({}, "owner", NOW, log())).toEqual({ state });
      expect(lines).toEqual([`portal: demo_db=${state}`]);
    },
  );

  it.each(["ok", "absent"] as const)("owner + %s: no line", (state) => {
    counts.mockReturnValue({ state, ...ZERO });
    expect(demoTileFor({}, "owner", NOW, log())?.state).toBe("ok");
    expect(lines).toEqual([]);
  });

  it.each(["demo", "guest"] as const)("%s: the store is not read and nothing is logged", (role) => {
    counts.mockReturnValue({ state: "busy", ...ZERO });
    expect(demoTileFor({}, role, NOW, log())).toBeNull();
    expect(counts).not.toHaveBeenCalled();
    expect(lines).toEqual([]);
  });
});
