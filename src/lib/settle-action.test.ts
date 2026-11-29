import { describe, expect, it, vi } from "vitest";
import { settledBy, settledFailBy } from "./settle-action";

type S = { tone: "ok" | "warning" | "error"; code: string } | null;

describe("settledBy", () => {
  it("settles the result after the await and returns it unchanged", async () => {
    const settle = vi.fn();
    const next: S = { tone: "ok", code: "invited" };
    const wrapped = settledBy(
      { settle },
      async () => next,
      (s) => `text:${s.code}`,
    );
    await expect(wrapped(next, "x")).resolves.toBe(next);
    expect(settle).toHaveBeenCalledWith({ tone: "ok", text: "text:invited", code: "invited" });
  });

  it("settles nothing for a null result", async () => {
    const settle = vi.fn();
    await settledBy(
      { settle },
      async (): Promise<S> => null,
      () => "",
    )(null, "x");
    expect(settle).not.toHaveBeenCalled();
  });
});

describe("settledFailBy", () => {
  it("settles the failure state as the last result", () => {
    const settle = vi.fn();
    const fail = settledFailBy(
      { settle },
      (): S => ({ tone: "error", code: "failed" }),
      (s) => s.code,
    );
    expect(fail("failed", { tone: "ok", code: "x" })).toEqual({ tone: "error", code: "failed" });
    expect(settle).toHaveBeenCalledWith({ tone: "error", text: "failed", code: "failed" });
  });
});
