import { describe, expect, it } from "vitest";
import { checkMarkdown, checkSubject, MARKDOWN_MAX, parseRecipients, RECIPIENTS_MAX, SUBJECT_MAX } from "./rules";

describe("parseRecipients", () => {
  it("splits on comma, semicolon and whitespace, lower-cases and dedupes", () => {
    expect(parseRecipients("A@x.com, b@x.com; a@X.com  c@x.com\tb@x.com")).toEqual({
      ok: true,
      list: ["a@x.com", "b@x.com", "c@x.com"],
    });
  });
  it("refuses an empty field", () => {
    expect(parseRecipients("  , ;")).toEqual({ ok: false, reason: "empty" });
  });
  it("refuses more than the cap and accepts exactly the cap", () => {
    const n = (k: number) => Array.from({ length: k }, (_, i) => `u${i}@x.com`).join(",");
    expect(parseRecipients(n(RECIPIENTS_MAX))).toMatchObject({ ok: true });
    expect(parseRecipients(n(RECIPIENTS_MAX + 1))).toEqual({ ok: false, reason: "too_many" });
  });
  it("names an invalid address", () => {
    expect(parseRecipients("ok@x.com, nope, a@b")).toEqual({ ok: false, reason: "invalid", invalid: ["nope", "a@b"] });
  });
  it("refuses CR, LF and NUL anywhere in the raw text before splitting", () => {
    for (const bad of ["a@x.com\r\nBcc: e@x.com", "a@x.com\nb@x.com", "a@x.com\0", "a@x.com\rb@x.com"]) {
      expect(parseRecipients(bad)).toMatchObject({ ok: false, reason: "invalid" });
    }
  });
});

describe("subject and body checks", () => {
  it("accepts a normal subject and refuses empty, CR/LF and over-long", () => {
    expect(checkSubject("Temat")).toBe(true);
    expect(checkSubject("   ")).toBe(false);
    expect(checkSubject("A\r\nBcc: x@y.com")).toBe(false);
    expect(checkSubject("A\nB")).toBe(false);
    expect(checkSubject("x".repeat(SUBJECT_MAX))).toBe(true);
    expect(checkSubject("x".repeat(SUBJECT_MAX + 1))).toBe(false);
  });
  it("accepts a body up to the cap, refuses empty and over-long", () => {
    expect(checkMarkdown("# ok")).toBe(true);
    expect(checkMarkdown(" \n ")).toBe(false);
    expect(checkMarkdown("x".repeat(MARKDOWN_MAX))).toBe(true);
    expect(checkMarkdown("x".repeat(MARKDOWN_MAX + 1))).toBe(false);
  });
});
