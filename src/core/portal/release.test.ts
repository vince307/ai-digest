import { describe, expect, it } from "vitest";
import { buildWord, serverBuild, tagWord } from "./release";

const SHA = "0b9e7d6c5a43f1e2d3c4b5a69788796a5b4c3d2e";
const OTHER = "3fa1c2d4e5b6a7988796a5b4c3d2e1f0a9b8c7d6";

describe("serverBuild", () => {
  it("returns the 40 hex sha from AI_DIGEST_BUILD_SHA", () => {
    expect(serverBuild({ AI_DIGEST_BUILD_SHA: SHA })).toBe(SHA);
  });

  it.each([undefined, "", "abc123", SHA.toUpperCase(), `${SHA}0`, "../../etc/passwd", "<script>"])(
    "returns null for %j",
    (value) => {
      expect(serverBuild({ AI_DIGEST_BUILD_SHA: value })).toBeNull();
    },
  );
});

describe("tagWord", () => {
  it("is the first 12 hex of a valid sha", () => {
    expect(tagWord({ AI_DIGEST_BUILD_SHA: SHA })).toBe(SHA.slice(0, 12));
  });

  it("is none when the env is empty, missing or malformed", () => {
    expect(tagWord({})).toBe("none");
    expect(tagWord({ AI_DIGEST_BUILD_SHA: "" })).toBe("none");
    expect(tagWord({ AI_DIGEST_BUILD_SHA: "not-a-sha" })).toBe("none");
  });
});

describe("buildWord", () => {
  const env = { AI_DIGEST_BUILD_SHA: SHA };

  it("absent or the literal none means none", () => {
    expect(buildWord(undefined, env)).toBe("none");
    expect(buildWord("none", env)).toBe("none");
  });

  it("is same when the client build equals the server's", () => {
    expect(buildWord(SHA, env)).toBe("same");
  });

  it("is the first 12 hex when the client build differs", () => {
    expect(buildWord(OTHER, env)).toBe(OTHER.slice(0, 12));
  });

  it("a client build with no server sha still names its prefix", () => {
    expect(buildWord(OTHER, {})).toBe(OTHER.slice(0, 12));
  });

  it("uppercase or short values are other", () => {
    expect(buildWord(SHA.toUpperCase(), env)).toBe("other");
    expect(buildWord("abc123", env)).toBe("other");
  });

  it("privacy: a path or markup is other, never the raw value", () => {
    for (const raw of ["/settings?token=abc", "<script>alert(1)</script>", "a@b.invalid"]) {
      const word = buildWord(raw, env);
      expect(word).toBe("other");
      expect(word).not.toContain(raw);
    }
  });
});
