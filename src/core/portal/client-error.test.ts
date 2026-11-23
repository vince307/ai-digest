import { beforeEach, describe, expect, it } from "vitest";
import { acceptClientError, resetClientErrorLimits } from "./client-error";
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
    expect(lines).toEqual(["portal: client_error kind=boundary route=/items/[id] name=TypeError digest=abc123 caller=owner"]);
  });

  it("adds a stream reason", () => {
    acceptClientError({ kind: "stream", route: "/settings", name: "Error", digest: "none", reason: "http_500" }, "owner", deps());
    expect(lines[0]).toBe("portal: client_error kind=stream route=/settings name=Error digest=none caller=owner reason=http_500");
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
