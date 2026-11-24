import { describe, expect, it } from "vitest";
import { CONFIRM_FAILED } from "@/lib/confirm-outcome";
import { confirmFailureMessage } from "./messages";

describe("confirmFailureMessage", () => {
  it("gives unavailable its own sentence", () => {
    expect(confirmFailureMessage({ tone: "error", code: "unavailable" }, CONFIRM_FAILED)).toBe(
      "Lista źródeł jest niedostępna.",
    );
  });

  it("keeps the kit's line for failed and a null state", () => {
    expect(confirmFailureMessage({ tone: "error", code: "failed" }, CONFIRM_FAILED)).toBe(CONFIRM_FAILED);
    expect(confirmFailureMessage(null, CONFIRM_FAILED)).toBe(CONFIRM_FAILED);
  });
});
