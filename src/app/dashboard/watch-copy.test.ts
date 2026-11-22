import { describe, expect, it } from "vitest";
import { WATCH_EMPTY, watchHeadline } from "./watch-copy";

describe("watchHeadline", () => {
  it.each([
    [1, "1 materiał wart Twojej uwagi."],
    [2, "2 materiały warte Twojej uwagi."],
    [4, "4 materiały warte Twojej uwagi."],
    [5, "5 materiałów wartych Twojej uwagi."],
    [12, "12 materiałów wartych Twojej uwagi."],
    [13, "13 materiałów wartych Twojej uwagi."],
    [21, "21 materiałów wartych Twojej uwagi."],
    [22, "22 materiały warte Twojej uwagi."],
    [25, "25 materiałów wartych Twojej uwagi."],
    [112, "112 materiałów wartych Twojej uwagi."],
  ])("%i", (n, text) => {
    expect(watchHeadline(n)).toBe(text);
  });

  it("has a neutral line for none", () => {
    expect(WATCH_EMPTY).toBe("Na razie nic nie ma werdyktu „Warto obejrzeć”.");
  });
});
