import { beforeEach, describe, expect, it } from "vitest";
import { resetPortalLog } from "./log";
import { logProcessError, logRequestError } from "./request-error";

let lines: string[];
const deps = () => ({ now: () => new Date("2026-11-15T10:00:00Z"), logError: (l: string) => void lines.push(l) });
const err = (digest?: string, message = "boom") => Object.assign(new TypeError(message), digest === undefined ? {} : { digest });

beforeEach(() => {
  resetPortalLog();
  lines = [];
});

describe("logRequestError", () => {
  it("prints route type, route path, digest and the error name", () => {
    logRequestError(err("abc123"), { routeType: "render", routePath: "/items/[id]" }, deps());
    expect(lines).toEqual(["portal: request_error route=render path=/items/[id] digest=abc123 tag=none | TypeError"]);
  });

  it("prints digest=none without a digest", () => {
    logRequestError(err(), { routeType: "action", routePath: "/" }, deps());
    expect(lines).toEqual(["portal: request_error route=action path=/ digest=none tag=none | TypeError"]);
  });

  it("skips control-flow throws (redirect, not found)", () => {
    logRequestError(err("NEXT_REDIRECT;replace;/login;307;"), { routeType: "render", routePath: "/" }, deps());
    logRequestError(err("NEXT_HTTP_ERROR_FALLBACK;404"), { routeType: "render", routePath: "/" }, deps());
    expect(lines).toEqual([]);
  });

  it("never prints a message, a query or an invalid value", () => {
    logRequestError(err("bad digest;x", "secret message"), { routeType: "weird", routePath: "/items?token=secret" }, deps());
    expect(lines).toEqual(["portal: request_error route=other path=other digest=none tag=none | TypeError"]);
    expect(lines.join("")).not.toMatch(/secret/);
  });

  it("adds the server release word: 12 hex of AI_DIGEST_BUILD_SHA, none without it", () => {
    const sha = "0b9e7d6c5a43f1e2d3c4b5a69788796a5b4c3d2e";
    logRequestError(err("abc123"), { routeType: "render", routePath: "/" }, { ...deps(), env: { AI_DIGEST_BUILD_SHA: sha } });
    logRequestError(err("abc123"), { routeType: "render", routePath: "/x" }, { ...deps(), env: { AI_DIGEST_BUILD_SHA: "junk" } });
    expect(lines).toEqual([
      "portal: request_error route=render path=/ digest=abc123 tag=0b9e7d6c5a43 | TypeError",
      "portal: request_error route=render path=/x digest=abc123 tag=none | TypeError",
    ]);
  });

  it("the longest line, with suppressed= and a coded tail, stays within 300 chars", () => {
    const sha = "0b9e7d6c5a43f1e2d3c4b5a69788796a5b4c3d2e";
    const e = Object.assign(new Error("x"), { name: "N".repeat(41), code: "C".repeat(41), digest: "D".repeat(32) });
    const path = "/" + "a".repeat(100);
    const d = { ...deps(), env: { AI_DIGEST_BUILD_SHA: sha } };
    logRequestError(e, { routeType: "render", routePath: path }, d);
    logRequestError(e, { routeType: "render", routePath: path }, d);
    logRequestError(e, { routeType: "render", routePath: path }, { ...d, now: () => new Date("2026-11-15T10:05:00Z") });
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(" suppressed=1 | ");
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(300);
  });

  it("never throws, even for a non-error", () => {
    expect(() => logRequestError(null, {}, { logError: () => { throw new Error("sink"); } })).not.toThrow();
  });
});

describe("caller word", () => {
  it("appends caller= after tag= when the caller is given", () => {
    logRequestError(err("abc123"), { routeType: "route", routePath: "/api/x" }, deps(), "owner");
    logRequestError(err("abc124"), { routeType: "route", routePath: "/api/x" }, deps(), "anon");
    expect(lines).toEqual([
      "portal: request_error route=route path=/api/x digest=abc123 tag=none caller=owner | TypeError",
      "portal: request_error route=route path=/api/x digest=abc124 tag=none caller=anon | TypeError",
    ]);
  });

  it("writes caller=guest for a guest, never an address", () => {
    logRequestError(err("abc125"), { routeType: "route", routePath: "/api/x" }, deps(), "guest");
    expect(lines).toEqual(["portal: request_error route=route path=/api/x digest=abc125 tag=none caller=guest | TypeError"]);
  });

  it("the longest line with caller= and suppressed= stays within 300 chars", () => {
    const sha = "0b9e7d6c5a43f1e2d3c4b5a69788796a5b4c3d2e";
    const e = Object.assign(new Error("x"), { name: "N".repeat(41), code: "C".repeat(41), digest: "D".repeat(32) });
    const path = "/" + "a".repeat(100);
    const d = { ...deps(), env: { AI_DIGEST_BUILD_SHA: sha } };
    logRequestError(e, { routeType: "render", routePath: path }, d, "owner");
    logRequestError(e, { routeType: "render", routePath: path }, { ...d, now: () => new Date("2026-11-15T10:05:00Z") }, "owner");
    expect(lines).toHaveLength(2);
    for (const l of lines) expect(l.length).toBeLessThanOrEqual(300);
  });
});

describe("logProcessError", () => {
  it("prints route=process with the kind as path and the error name", () => {
    logProcessError("rejection", new TypeError("secret message https://x.test/?q=1"), deps());
    logProcessError("uncaught", Object.assign(new Error("m"), { name: "SqliteError", code: "SQLITE_BUSY" }), deps());
    expect(lines).toEqual([
      "portal: request_error route=process path=rejection digest=none tag=none | TypeError",
      "portal: request_error route=process path=uncaught digest=none tag=none | SqliteError SQLITE_BUSY",
    ]);
    expect(lines.join("")).not.toMatch(/secret|https|caller=/);
  });

  it("a non-Error reason is NonError and the function never throws", () => {
    logProcessError("rejection", "just a string", deps());
    expect(lines).toEqual(["portal: request_error route=process path=rejection digest=none tag=none | NonError"]);
    const bad = { get name(): string { throw new Error("getter"); } };
    expect(() => logProcessError("uncaught", bad, deps())).not.toThrow();
    expect(() => logProcessError("uncaught", new Error("x"), { logError: () => { throw new Error("sink"); } })).not.toThrow();
  });
});
