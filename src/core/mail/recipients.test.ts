import { describe, expect, it } from "vitest";
import * as shareRules from "../share/rules";
import { formatRecipients, parseRecipients, RECIPIENTS_MAX } from "./recipients";

describe("recipients module", () => {
  it("formatRecipients is the comma-joined stored form and round-trips through the parser", () => {
    const parsed = parseRecipients("A@x.invalid; b@x.invalid");
    expect(parsed.ok && formatRecipients(parsed.list)).toBe("a@x.invalid,b@x.invalid");
    expect(parseRecipients("a@x.invalid,b@x.invalid")).toEqual({ ok: true, list: ["a@x.invalid", "b@x.invalid"] });
  });

  it("the share rules module re-exports the same parser and cap", () => {
    expect(shareRules.parseRecipients).toBe(parseRecipients);
    expect(shareRules.RECIPIENTS_MAX).toBe(RECIPIENTS_MAX);
  });
});
