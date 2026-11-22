import { describe, expect, it } from "vitest";
import { isPlaceholderThumbnail, youtubeThumbnailUrl } from "./youtube-thumbnail";

describe("youtubeThumbnailUrl", () => {
  it("builds the mqdefault url for a video id", () => {
    expect(youtubeThumbnailUrl("dQw4w9WgXcQ")).toBe("https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg");
  });

  it("refuses a post id", () => {
    expect(youtubeThumbnailUrl("post-0a1b2c")).toBeNull();
  });

  it("refuses anything that is not an id", () => {
    expect(youtubeThumbnailUrl("")).toBeNull();
    expect(youtubeThumbnailUrl("../x")).toBeNull();
    expect(youtubeThumbnailUrl("a/b")).toBeNull();
    expect(youtubeThumbnailUrl("a".repeat(65))).toBeNull();
  });

  it("accepts a 64-char id", () => {
    expect(youtubeThumbnailUrl("a".repeat(64))).not.toBeNull();
  });
});

describe("isPlaceholderThumbnail", () => {
  it.each([
    [0, true],
    [120, true],
    [121, false],
    [320, false],
  ])("width %i -> %s", (w, expected) => {
    expect(isPlaceholderThumbnail(w)).toBe(expected);
  });
});
