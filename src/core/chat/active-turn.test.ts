import { afterEach, describe, expect, it, vi } from "vitest";

describe("active turn registry", () => {
  afterEach(() => vi.resetModules());

  it("is one registry across separately loaded copies of the module (route handler and Server Action bundles)", async () => {
    const route = await import("./active-turn");
    vi.resetModules();
    const action = await import("./active-turn");
    expect(action).not.toBe(route);
    const turn = route.beginTurn();
    expect(turn).not.toBeNull();
    expect(action.activeTurn()).toBe(turn!.id);
    expect(action.stopTurn(turn!.id)).toBe(true);
    expect(turn!.end).toEqual({ status: "stopped", reason: "stopped" });
    route.clearTurn();
    expect(action.activeTurn()).toBeNull();
  });
});
