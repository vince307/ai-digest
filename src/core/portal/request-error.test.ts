import { beforeEach, describe, expect, it } from "vitest";
import { resetPortalLog } from "./log";
import { logRequestError } from "./request-error";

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
    expect(lines).toEqual(["portal: request_error route=render path=/items/[id] digest=abc123 | TypeError"]);
  });

  it("prints digest=none without a digest", () => {
    logRequestError(err(), { routeType: "action", routePath: "/" }, deps());
    expect(lines).toEqual(["portal: request_error route=action path=/ digest=none | TypeError"]);
  });

  it("skips control-flow throws (redirect, not found)", () => {
    logRequestError(err("NEXT_REDIRECT;replace;/login;307;"), { routeType: "render", routePath: "/" }, deps());
    logRequestError(err("NEXT_HTTP_ERROR_FALLBACK;404"), { routeType: "render", routePath: "/" }, deps());
    expect(lines).toEqual([]);
  });

  it("never prints a message, a query or an invalid value", () => {
    logRequestError(err("bad digest;x", "secret message"), { routeType: "weird", routePath: "/items?token=secret" }, deps());
    expect(lines).toEqual(["portal: request_error route=other path=other digest=none | TypeError"]);
    expect(lines.join("")).not.toMatch(/secret/);
  });

  it("never throws, even for a non-error", () => {
    expect(() => logRequestError(null, {}, { logError: () => { throw new Error("sink"); } })).not.toThrow();
  });
});
