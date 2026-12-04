import { beforeEach, describe, expect, it, vi } from "vitest";
import { acceptClientError, flushClientErrorDrops, refuseClientError, resetClientErrorLimits } from "./client-error";
import { resetPortalLog } from "./log";

const good = { kind: "boundary", route: "/items/[id]", name: "TypeError", digest: "abc123" };
let lines: string[];
let t: number;
const deps = () => ({ logError: (l: string) => lines.push(l), now: () => new Date(t) });

beforeEach(() => {
  lines = [];
  t = Date.UTC(2026, 10, 23, 12, 0, 0);
  resetClientErrorLimits();
  resetPortalLog();
});

describe("acceptClientError", () => {
  it("accepts a report and logs one fixed-word line", () => {
    expect(acceptClientError(good, "owner", deps()).status).toBe(204);
    expect(lines).toEqual(["portal: client_error kind=boundary route=/items/[id] name=TypeError digest=abc123 caller=owner tag=none build=none"]);
  });

  it("adds a stream reason", () => {
    acceptClientError({ kind: "stream", route: "/settings", name: "Error", digest: "none", reason: "http_500" }, "owner", deps());
    expect(lines[0]).toBe("portal: client_error kind=stream route=/settings name=Error digest=none caller=owner reason=http_500 tag=none build=none");
  });

  it.each([
    ["unknown kind", { ...good, kind: "evil" }],
    ["planted route", { ...good, route: "/items/secret-id" }],
    ["address-shaped name", { ...good, name: "kamil@example.com" }],
    ["bad digest", { ...good, digest: "a b" }],
    ["bad reason", { ...good, reason: "oops" }],
    ["not an object", "str"],
    ["null", null],
    ["array", []],
  ])("refuses %s with 400 and one refused line", (_n, body) => {
    expect(acceptClientError(body, "anon", deps()).status).toBe(400);
    expect(lines).toEqual(["portal: client_error=refused reason=bad_request cause=bad_body caller=anon"]);
  });

  it("never logs planted message, url, stack or address text", () => {
    const planted = { ...good, message: "SECRET-MSG", url: "https://x.example/?q=SECRET-URL", stack: "SECRET-STACK at x", extra: "a@b.pl" };
    expect(acceptClientError(planted, "owner", deps()).status).toBe(204);
    acceptClientError({ ...good, name: "a@b.pl" }, "owner", deps());
    const all = lines.join("\n");
    for (const s of ["SECRET", "a@b.pl", "https://", "stack"]) expect(all).not.toContain(s);
  });

  it("caps anon at 20 per window, then 429 with one capped line", () => {
    for (let i = 0; i < 20; i++) {
      expect(acceptClientError({ ...good, digest: `d${i}` }, "anon", deps()).status).toBe(204);
    }
    expect(acceptClientError({ ...good, digest: "d21" }, "anon", deps()).status).toBe(429);
    expect(acceptClientError({ ...good, digest: "d22" }, "anon", deps()).status).toBe(429);
    expect(lines.filter((l) => l === "portal: client_error=capped caller=anon")).toHaveLength(1);
  });

  it("caps owner at 60 and the callers are independent", () => {
    for (let i = 0; i < 60; i++) expect(acceptClientError({ ...good, digest: `d${i}` }, "owner", deps()).status).toBe(204);
    expect(acceptClientError(good, "owner", deps()).status).toBe(429);
    expect(acceptClientError({ ...good, digest: "z" }, "anon", deps()).status).toBe(204);
  });

  it("rolls the window after 10 minutes", () => {
    for (let i = 0; i < 21; i++) acceptClientError({ ...good, digest: `d${i}` }, "anon", deps());
    t += 10 * 60_000 + 1;
    expect(acceptClientError({ ...good, digest: "later" }, "anon", deps()).status).toBe(204);
  });
});

describe("demo caller", () => {
  it("logs caller=demo and caps demo at 20, independent of the other callers", () => {
    expect(acceptClientError(good, "demo", deps()).status).toBe(204);
    expect(lines).toEqual(["portal: client_error kind=boundary route=/items/[id] name=TypeError digest=abc123 caller=demo tag=none build=none"]);
    for (let i = 1; i < 20; i++) expect(acceptClientError({ ...good, digest: `m${i}` }, "demo", deps()).status).toBe(204);
    expect(acceptClientError({ ...good, digest: "m20" }, "demo", deps()).status).toBe(429);
    expect(lines.filter((l) => l === "portal: client_error=capped caller=demo")).toHaveLength(1);
    expect(acceptClientError({ ...good, digest: "o" }, "guest", deps()).status).toBe(204);
  });
});

const SHA = "0b9e7d6c5a43f1e2d3c4b5a69788796a5b4c3d2e";
const OLD = "1111111111112222222222223333333333334444";

describe("guest caller", () => {
  it("logs caller=guest and caps guests at 30, independent of owner and anon", () => {
    expect(acceptClientError(good, "guest", deps()).status).toBe(204);
    expect(lines).toEqual(["portal: client_error kind=boundary route=/items/[id] name=TypeError digest=abc123 caller=guest tag=none build=none"]);
    for (let i = 1; i < 30; i++) expect(acceptClientError({ ...good, digest: `g${i}` }, "guest", deps()).status).toBe(204);
    expect(acceptClientError({ ...good, digest: "g30" }, "guest", deps()).status).toBe(429);
    expect(lines.filter((l) => l === "portal: client_error=capped caller=guest")).toHaveLength(1);
    expect(acceptClientError({ ...good, digest: "o1" }, "owner", deps()).status).toBe(204);
    expect(acceptClientError({ ...good, digest: "a1" }, "anon", deps()).status).toBe(204);
  });

  it("a guest refusal and a bad body carry caller=guest", () => {
    refuseClientError("bad_type", "guest", deps());
    acceptClientError("x", "guest", deps());
    expect(lines).toEqual([
      "portal: client_error=refused reason=bad_request cause=bad_type caller=guest",
      "portal: client_error=refused reason=bad_request cause=bad_body caller=guest",
    ]);
  });

  it("the exit flush covers the guest window as the third class", () => {
    for (let i = 0; i < 33; i++) acceptClientError({ ...good, digest: `g${i}` }, "guest", deps());
    lines.length = 0;
    flushClientErrorDrops(deps());
    expect(lines).toEqual(["portal: client_error=dropped caller=guest dropped=3"]);
    flushClientErrorDrops(deps());
    expect(lines).toHaveLength(1);
  });
});

describe("release words (OB-236)", () => {
  const withEnv = (sha?: string) => ({ ...deps(), env: { AI_DIGEST_BUILD_SHA: sha } });
  it("tag= is the server's build and build= is the client's, as a word", () => {
    acceptClientError({ ...good, build: SHA }, "owner", withEnv(SHA));
    acceptClientError({ ...good, digest: "b", build: OLD }, "owner", withEnv(SHA));
    acceptClientError({ ...good, digest: "c" }, "owner", withEnv(SHA));
    expect(lines).toEqual([
      "portal: client_error kind=boundary route=/items/[id] name=TypeError digest=abc123 caller=owner tag=0b9e7d6c5a43 build=same",
      "portal: client_error kind=boundary route=/items/[id] name=TypeError digest=b caller=owner tag=0b9e7d6c5a43 build=111111111111",
      "portal: client_error kind=boundary route=/items/[id] name=TypeError digest=c caller=owner tag=0b9e7d6c5a43 build=none",
    ]);
  });

  it("free text in build never reaches a line", () => {
    acceptClientError({ ...good, build: "/etc/passwd <script>SECRET" }, "owner", withEnv(SHA));
    acceptClientError({ ...good, digest: "u", build: SHA.toUpperCase() }, "owner", withEnv(SHA));
    expect(lines[0]).toMatch(/ build=other$/);
    expect(lines[1]).toMatch(/ build=other$/);
    expect(lines.join("\n")).not.toMatch(/passwd|SECRET|script/);
  });

  it("a non-string build is a bad body", () => {
    expect(acceptClientError({ ...good, build: 5 }, "owner", withEnv(SHA)).status).toBe(400);
  });
});

describe("refusal lines (OB-237)", () => {
  it("logs 415 and 413 refusals with a fixed cause", () => {
    refuseClientError("bad_type", "anon", deps());
    refuseClientError("too_large", "anon", deps());
    expect(lines).toEqual([
      "portal: client_error=refused reason=bad_request cause=bad_type caller=anon",
      "portal: client_error=refused reason=bad_request cause=too_large caller=anon",
    ]);
  });

  it("a bucket full of accepted reports also silences refusals", () => {
    for (let i = 0; i < 20; i++) acceptClientError({ ...good, digest: `d${i}` }, "anon", deps());
    lines.length = 0;
    refuseClientError("too_large", "anon", deps());
    expect(lines).toEqual([]);
  });
});

describe("dropped= (OB-237)", () => {
  it("the first call after a window with drops logs the count once", () => {
    for (let i = 0; i < 23; i++) acceptClientError({ ...good, digest: `d${i}` }, "anon", deps());
    t += 10 * 60_000 + 1;
    acceptClientError({ ...good, digest: "later" }, "anon", deps());
    acceptClientError({ ...good, digest: "later2" }, "anon", deps());
    expect(lines.filter((l) => l.startsWith("portal: client_error=dropped"))).toEqual([
      "portal: client_error=dropped caller=anon dropped=3",
    ]);
  });

  it("no dropped line after a clean window", () => {
    acceptClientError(good, "anon", deps());
    t += 10 * 60_000 + 1;
    acceptClientError({ ...good, digest: "later" }, "anon", deps());
    expect(lines.some((l) => l.includes("dropped"))).toBe(false);
  });
});

describe("new words (OB-234, OB-239, OB-240)", () => {
  it.each(["network", "cut"])("a stream with reason=%s is accepted", (reason) => {
    expect(acceptClientError({ kind: "stream", route: "/settings", name: "TypeError", digest: "none", reason }, "owner", deps()).status).toBe(204);
  });
  it("kind thumb is accepted only with reason all_failed, and that reason only on kind thumb", () => {
    const thumb = (reason?: string) => ({ kind: "thumb", route: "/items", name: "Error", digest: "none", ...(reason ? { reason } : {}) });
    expect(acceptClientError(thumb("all_failed"), "owner", deps()).status).toBe(204);
    expect(lines[0]).toContain("kind=thumb route=/items name=Error digest=none caller=owner reason=all_failed");
    expect(acceptClientError(thumb("network"), "owner", deps()).status).toBe(400);
    expect(acceptClientError(thumb(), "owner", deps()).status).toBe(400);
    const other = { kind: "stream", route: "/items", name: "Error", digest: "none", reason: "all_failed" };
    expect(acceptClientError(other, "owner", deps()).status).toBe(400);
    expect(acceptClientError({ ...other, kind: "poll" }, "owner", deps()).status).toBe(400);
  });

  it("kind poll accepts http_502 and network, refuses bad_frame", () => {
    const poll = (reason: string) => ({ kind: "poll", route: "/", name: "Error", digest: "none", reason });
    expect(acceptClientError(poll("http_502"), "owner", deps()).status).toBe(204);
    expect(acceptClientError(poll("network"), "owner", deps()).status).toBe(204);
    expect(acceptClientError(poll("bad_frame"), "owner", deps()).status).toBe(400);
    expect(lines[0]).toContain("kind=poll route=/ name=Error digest=none caller=owner reason=http_502");
  });
});

describe("line length", () => {
  it("the longest client_error line with suppressed= stays within 300 chars", () => {
    const longest = { kind: "unhandled_rejection", route: "/items/[id]/share", name: "N".repeat(41), digest: "D".repeat(32), reason: "http_503", build: OLD };
    acceptClientError(longest, "owner", { ...deps(), env: { AI_DIGEST_BUILD_SHA: SHA } });
    expect(lines[0]!.length).toBeLessThanOrEqual(300);
  });
});

describe("flush and bad_body window (OB-261, F4/F5)", () => {
  it("flushClientErrorDrops prints the pending count once", () => {
    for (let i = 0; i < 23; i++) acceptClientError({ ...good, digest: `d${i}` }, "anon", deps());
    lines.length = 0;
    flushClientErrorDrops(deps());
    expect(lines).toEqual(["portal: client_error=dropped caller=anon dropped=3"]);
    flushClientErrorDrops(deps());
    expect(lines).toHaveLength(1);
  });

  it("25 bad bodies in one window give 20 refusal lines and 5 drops", () => {
    for (let i = 0; i < 25; i++) acceptClientError({ ...good, kind: `x${i}` }, "anon", deps());
    lines.length = 0;
    flushClientErrorDrops(deps());
    expect(lines).toEqual(["portal: client_error=dropped caller=anon dropped=5"]);
  });

  it("limiter state is shared between module instances", async () => {
    for (let i = 0; i < 22; i++) acceptClientError({ ...good, digest: `d${i}` }, "anon", deps());
    vi.resetModules();
    const other = await import("./client-error");
    lines.length = 0;
    other.flushClientErrorDrops(deps());
    expect(lines).toEqual(["portal: client_error=dropped caller=anon dropped=2"]);
  });
});
