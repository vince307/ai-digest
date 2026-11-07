import { describe, expect, it } from "vitest";
import { classifySource } from "./source-url";

const ID = "UCb2Y3vMeD6N4WDt5Acw7Arw";

describe("classifySource", () => {
  it.each([
    ["@theo", "@theo"],
    ["https://www.youtube.com/@przeprogramowani", "@przeprogramowani"],
    ["https://m.youtube.com/@abc/videos?view=0", "@abc"],
    ["youtube.com/@abc/videos", "@abc"],
    ["https://youtube.com/@%C5%82ukasz", "@łukasz"],
  ])("handle from %s", (input, handle) => {
    expect(classifySource(input)).toEqual({ kind: "youtube", by: { handle } });
  });

  it("channel id from /channel/UC...", () => {
    expect(classifySource(`https://www.youtube.com/channel/${ID}`)).toEqual({ kind: "youtube", by: { id: ID } });
  });

  it("username from /user/", () => {
    expect(classifySource("https://www.youtube.com/user/somebody")).toEqual({
      kind: "youtube",
      by: { username: "somebody" },
    });
  });

  it.each([
    "https://www.youtube.com/c/SomeName",
    "https://youtu.be/abc123",
    "https://www.youtube.com/watch?v=abc",
    "https://www.youtube.com/shorts/abc",
    "https://www.youtube.com/playlist?list=PL1",
    "https://www.youtube.com/live/abc",
    "https://www.youtube.com/SomeName",
    "https://music.youtube.com/channel/" + ID,
    "https://www.youtube.com/feeds/videos.xml?channel_id=" + ID,
    "https://www.youtube-nocookie.com/embed/abc",
    "https://www.youtube.com/channel/UCshort",
    "ftp://example.com/feed",
    "just some text",
    "",
  ])("rejects %s", (input) => {
    expect(classifySource(input).kind).toBe("rejected");
  });

  it("never classifies a youtube host as a blog", () => {
    for (const u of ["https://youtube.com/x", "https://a.youtu.be/x", "https://music.youtube.com/"]) {
      expect(classifySource(u).kind).not.toBe("blog");
    }
  });

  it("another host is a blog, as given", () => {
    expect(classifySource("https://example.com/feed.xml")).toEqual({ kind: "blog", url: "https://example.com/feed.xml" });
    expect(classifySource("http://notyoutube.com/x").kind).toBe("blog");
  });
});
