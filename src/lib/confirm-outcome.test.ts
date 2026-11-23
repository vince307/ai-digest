import { describe, expect, it, vi } from "vitest";
import { UnrecognizedActionError } from "next/dist/client/components/unrecognized-action-error";

vi.mock("./client-error", () => ({ reportClientError: vi.fn(async () => true) }));

import { runConfirm, CONFIRM_FAILED } from "./confirm-outcome";

describe("runConfirm", () => {
  it("is done when the caller returns null", async () => {
    expect(await runConfirm(async () => null)).toEqual({ done: true });
  });

  it("shows the caller's sentence when it returns one", async () => {
    expect(await runConfirm(async () => "To źródło już zniknęło.")).toEqual({
      done: false,
      skew: false,
      message: "To źródło już zniknęło.",
    });
  });

  it("never shows a thrown message, only the fixed sentence", async () => {
    const out = await runConfirm(async () => {
      throw new Error("SQLITE_BUSY: secret detail");
    });
    expect(out).toEqual({ done: false, skew: false, message: CONFIRM_FAILED });
    expect(JSON.stringify(out)).not.toContain("SQLITE");
    expect(CONFIRM_FAILED).toBe("Nie udało się usunąć. Spróbuj ponownie.");
  });

  it("marks a version skew so the dialog shows the refresh prompt", async () => {
    const out = await runConfirm(async () => {
      throw new UnrecognizedActionError("gone");
    });
    expect(out).toMatchObject({ done: false, skew: true });
  });
});
