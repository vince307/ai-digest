import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetPortalLog } from "./log";
import { guestCookieName, sessionCookieName } from "./config";
import { onRequestError, register } from "../../instrumentation";

const GUARD = Symbol.for("ai-digest.process-handlers");
let lines: string[];

beforeEach(() => {
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  resetPortalLog();
  lines = [];
  vi.spyOn(console, "error").mockImplementation((l: unknown) => void lines.push(String(l)));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  delete (globalThis as Record<symbol, unknown>)[GUARD];
});

describe("onRequestError", () => {
  it("classes the caller by the cookie header and never prints the cookie value, message or URL", async () => {
    const marker = "COOKIEVALUE-marker-123";
    const ctx = { routeType: "route", routePath: "/api/x" };
    await onRequestError(new TypeError("MESSAGE-marker"), { url: "/x?q=URLMARKER", headers: { cookie: `${sessionCookieName(false)}=${marker}` } }, ctx);
    await onRequestError(new RangeError("MESSAGE-marker"), { headers: { cookie: "other=1" } }, ctx);
    await onRequestError(new SyntaxError("MESSAGE-marker"), undefined, ctx);
    expect(lines.map((l) => /caller=(\w+)/.exec(l)?.[1])).toEqual(["owner", "anon", "anon"]);
    expect(lines.join("\n")).not.toMatch(/marker|MARKER/i);
  });
});

describe("onRequestError guest", () => {
  it("classes the guest cookie as caller=guest and the owner cookie still wins", async () => {
    const ctx = { routeType: "route", routePath: "/api/x" };
    await onRequestError(new TypeError("MESSAGE-marker"), { headers: { cookie: `${guestCookieName(false)}=GUESTVALUE-marker` } }, ctx);
    await onRequestError(new RangeError("MESSAGE-marker"), { headers: { cookie: `${guestCookieName(false)}=g; ${sessionCookieName(false)}=o` } }, ctx);
    expect(lines.map((l) => /caller=(\w+)/.exec(l)?.[1])).toEqual(["guest", "owner"]);
    expect(lines.join("\n")).not.toMatch(/marker|MARKER/i);
  });
});

describe("register", () => {
  it("installs exactly one uncaughtException, unhandledRejection and exit listener across two calls", async () => {
    const events: string[] = ["uncaughtException", "unhandledRejection", "exit"];
    const known = events.map((e) => (process as NodeJS.EventEmitter).listeners(e));
    await register();
    await register();
    const added = events.map((e, i) => (process as NodeJS.EventEmitter).listeners(e).filter((l) => !known[i].includes(l)));
    for (const [i, ls] of added.entries()) for (const l of ls) process.removeListener(events[i] as never, l as never);
    expect(added.map((ls) => ls.length)).toEqual([1, 1, 1]);
  });
});
