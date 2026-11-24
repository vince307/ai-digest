import { describe, expect, it } from "vitest";
import {
  CLIENT_ERROR_KINDS,
  POLL_REASON,
  ROUTE_PATTERNS,
  STREAM_REASON,
  errorCodeLine,
  errorDigest,
  errorName,
  routePattern,
} from "./client-error";

describe("client error words", () => {
  it("lists the kinds and route patterns", () => {
    expect([...CLIENT_ERROR_KINDS]).toEqual([
      "boundary",
      "global",
      "window_error",
      "unhandled_rejection",
      "action_skew",
      "action_reject",
      "stream",
      "poll",
      "thumb",
    ]);
    expect([...ROUTE_PATTERNS]).toEqual([
      "/",
      "/login",
      "/login/verify",
      "/items",
      "/items/[id]",
      "/items/[id]/share",
      "/sources",
      "/settings",
      "other",
    ]);
  });

  it.each([
    ["/", "/"],
    ["/login", "/login"],
    ["/login/verify", "/login/verify"],
    ["/items", "/items"],
    ["/items/abc123", "/items/[id]"],
    ["/items/abc123/share", "/items/[id]/share"],
    ["/sources", "/sources"],
    ["/settings", "/settings"],
    ["/items/a/b/c", "other"],
    ["/secret/x", "other"],
  ])("routePattern(%s) = %s", (path, expected) => {
    expect(routePattern(path)).toBe(expected);
  });

  it("drops the query and the hash", () => {
    expect(routePattern("/items?q=secret@x.pl")).toBe("/items");
    expect(routePattern("/settings#frag")).toBe("/settings");
  });

  it("errorName keeps a valid name only", () => {
    expect(errorName(new TypeError("boom"))).toBe("TypeError");
    expect(errorName("a string")).toBe("NonError");
    expect(errorName(null)).toBe("NonError");
    const e = new Error("x");
    e.name = "kamil@example.com";
    expect(errorName(e)).toBe("Error");
  });

  it("errorDigest keeps a plain digest only", () => {
    expect(errorDigest({ digest: "abc123" })).toBe("abc123");
    expect(errorDigest({ digest: "NEXT_REDIRECT" })).toBe("none");
    expect(errorDigest({ digest: "has space" })).toBe("none");
    expect(errorDigest({})).toBe("none");
    expect(errorDigest(null)).toBe("none");
  });

  it("errorCodeLine is the Kod błędu line only for a real digest", () => {
    expect(errorCodeLine({ digest: "abc123" })).toBe("Kod błędu: abc123");
    expect(errorCodeLine(new Error("client"))).toBeNull();
    expect(errorCodeLine({ digest: "NEXT_REDIRECT" })).toBeNull();
    expect(errorCodeLine(null)).toBeNull();
  });
});

describe("reason words", () => {
  it.each(["http_500", "bad_frame", "client", "network", "cut"])("stream reason %s", (w) =>
    expect(STREAM_REASON.test(w)).toBe(true),
  );
  it.each(["", "oops", "http_5", "network "])("stream refuses %j", (w) => expect(STREAM_REASON.test(w)).toBe(false));
  it.each(["http_502", "network"])("poll reason %s", (w) => expect(POLL_REASON.test(w)).toBe(true));
  it.each(["bad_frame", "client", "cut", "http_5"])("poll refuses %s", (w) => expect(POLL_REASON.test(w)).toBe(false));
});
