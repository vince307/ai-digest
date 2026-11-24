import { describe, expect, it, vi, beforeEach } from "vitest";
import { redirect } from "next/navigation";
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";

const report = vi.hoisted(() => vi.fn(async (input: { kind: string }) => input !== undefined));
vi.mock("./client-error", () => ({ reportClientError: report }));

import { callGuarded, guardAction, reportActionFailure } from "./guard-action";

type S = { tone: string; code: string } | null;
const onFail = (kind: "skew" | "failed"): S => ({ tone: "error", code: kind === "skew" ? "stale" : "failed" });

function redirectError(): unknown {
  try {
    redirect("/after");
  } catch (e) {
    return e;
  }
  throw new Error("redirect did not throw");
}

beforeEach(() => report.mockClear());

describe("guardAction", () => {
  it("passes a result through without a report", async () => {
    const ok: S = { tone: "ok", code: "saved" };
    const run = guardAction<S>(async () => ok, onFail);
    expect(await run(null, new FormData())).toBe(ok);
    expect(report).not.toHaveBeenCalled();
  });

  it("maps an UnrecognizedActionError to skew and reports action_skew once", async () => {
    const run = guardAction<S>(async () => {
      throw new UnrecognizedActionError("Server Action not found");
    }, onFail);
    expect(await run(null, new FormData())).toEqual({ tone: "error", code: "stale" });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0]![0]).toMatchObject({ kind: "action_skew" });
  });

  it("maps any other throw to failed and reports action_reject", async () => {
    const run = guardAction<S>(async () => {
      throw new TypeError("Failed to fetch");
    }, onFail);
    expect(await run(null, new FormData())).toEqual({ tone: "error", code: "failed" });
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0]![0]).toMatchObject({ kind: "action_reject" });
  });

  it("hands the previous state to onFail", async () => {
    const prev: S = { tone: "ok", code: "before" };
    const seen = vi.fn(() => prev);
    const run = guardAction<S>(async () => {
      throw new Error("x");
    }, seen);
    await run(prev, new FormData());
    expect(seen).toHaveBeenCalledWith("failed", prev);
  });

  it("rethrows a Next redirect untouched and reports nothing", async () => {
    const err = redirectError();
    const run = guardAction<S>(async () => {
      throw err;
    }, onFail);
    await expect(run(null, new FormData())).rejects.toBe(err);
    expect(report).not.toHaveBeenCalled();
  });

  it("rethrows a redirect wrapped as a cause", async () => {
    const inner = redirectError();
    const wrapped = new Error("wrapped", { cause: inner });
    const run = guardAction<S>(async () => {
      throw wrapped;
    }, onFail);
    await expect(run(null, new FormData())).rejects.toBe(inner);
    expect(report).not.toHaveBeenCalled();
  });
});

describe("reportActionFailure", () => {
  it("reports action_skew for a skew and action_reject otherwise", () => {
    expect(reportActionFailure(new UnrecognizedActionError("x"))).toBe("skew");
    expect(reportActionFailure(new Error("boom"))).toBe("failed");
    expect(report.mock.calls.map((c) => c[0].kind)).toEqual(["action_skew", "action_reject"]);
  });

  it("rethrows control flow and reports nothing", () => {
    const err = redirectError();
    expect(() => reportActionFailure(err)).toThrow();
    expect(report).not.toHaveBeenCalled();
  });
});

describe("callGuarded", () => {
  it("returns the value", async () => {
    expect(await callGuarded(async () => 7)).toEqual({ ok: true, value: 7 });
  });

  it("classifies skew and failure and reports", async () => {
    expect(
      await callGuarded(async () => {
        throw new UnrecognizedActionError("x");
      }),
    ).toEqual({ ok: false, kind: "skew" });
    expect(
      await callGuarded(async () => {
        throw new Error("y");
      }),
    ).toEqual({ ok: false, kind: "failed" });
    expect(report).toHaveBeenCalledTimes(2);
  });

  it("rethrows a redirect", async () => {
    const err = redirectError();
    await expect(
      callGuarded(async () => {
        throw err;
      }),
    ).rejects.toBe(err);
  });
});
