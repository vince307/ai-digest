import { describe, expect, it } from "vitest";
import { invalidWords } from "./queue-copy";

describe("invalidWords", () => {
  it.each([
    [1, "streszczenie nie da się odczytać"],
    [2, "streszczenia nie da się odczytać"],
    [5, "streszczeń nie da się odczytać"],
    [22, "streszczenia nie da się odczytać"],
    [12, "streszczeń nie da się odczytać"],
  ])("%i unreadable summaries", (n, words) => {
    expect(invalidWords(n)).toBe(words);
  });

  it("is silent at 0", () => {
    expect(invalidWords(0)).toBeNull();
  });
});
