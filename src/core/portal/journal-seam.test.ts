import { beforeEach, describe, expect, it } from "vitest";
import { PORTAL_ERROR_EREs } from "../../../deploy/engine-line-fixtures";
import { acceptClientError, resetClientErrorLimits } from "./client-error";
import { resetPortalLog } from "./log";
import { logRequestError } from "./request-error";

// The seam of the daily counter (`portal_errors_line` in deploy/systemd/ai-digest-run.sh): real lines of the portal,
// built by the portal's own functions, against the EREs the wrapper greps with.
const re = (ere: string) => new RegExp(ere);
const matches = (line: string) => ({
  requestError: re(PORTAL_ERROR_EREs.requestError).test(line),
  clientOwner: re(PORTAL_ERROR_EREs.clientOwner).test(line),
  skew: re(PORTAL_ERROR_EREs.skew).test(line),
  thumb: re(PORTAL_ERROR_EREs.thumb).test(line),
  capped: re(PORTAL_ERROR_EREs.capped).test(line),
});
const NONE = { requestError: false, clientOwner: false, skew: false, thumb: false, capped: false };

let lines: string[];
let t: number;
const deps = () => ({ logError: (l: string) => void lines.push(l), now: () => new Date(t) });
const SHA = "0b9e7d6c5a43f1e2d3c4b5a69788796a5b4c3d2e";
const report = (kind: string, extra: Record<string, string> = {}) => ({ kind, route: "/settings", name: "Error", digest: "none", ...extra });

beforeEach(() => {
  lines = [];
  t = Date.UTC(2026, 10, 23, 12, 0, 0);
  resetClientErrorLimits();
  resetPortalLog();
});

describe("portal lines against the daily counter EREs", () => {
  it("a request_error line (new image with tag=, and without) is counted as a request error only", () => {
    logRequestError(Object.assign(new TypeError("x"), { digest: "d1" }), { routeType: "action", routePath: "/settings" }, { ...deps(), env: { AI_DIGEST_BUILD_SHA: SHA } });
    expect(lines[0]).toContain(" tag=0b9e7d6c5a43 ");
    expect(matches(lines[0]!)).toEqual({ ...NONE, requestError: true });
    // what the previous image printed: no tag= field
    expect(matches("portal: request_error route=action path=/settings digest=123 | TypeError")).toEqual({ ...NONE, requestError: true });
  });

  it("an owner client_error is an owner error, with new fields (tag=, build=) and without them", () => {
    acceptClientError(report("window_error", { build: SHA }), "owner", { ...deps(), env: { AI_DIGEST_BUILD_SHA: SHA } });
    expect(lines[0]).toContain("caller=owner");
    expect(lines[0]).toContain(" build=same");
    expect(matches(lines[0]!)).toEqual({ ...NONE, clientOwner: true });
    expect(matches("portal: client_error kind=window_error route=/ name=Error digest=none caller=owner")).toEqual({ ...NONE, clientOwner: true });
  });

  it("an owner action_skew is both an owner client_error and a skew (the wrapper subtracts it)", () => {
    acceptClientError(report("action_skew"), "owner", deps());
    expect(matches(lines[0]!)).toEqual({ ...NONE, clientOwner: true, skew: true });
  });

  it("an owner thumb report is an owner client_error and a thumb (the wrapper subtracts it), anon matches nothing", () => {
    acceptClientError(report("thumb", { route: "/items", reason: "all_failed" }), "owner", deps());
    expect(lines[0]).toContain("kind=thumb route=/items name=Error digest=none caller=owner reason=all_failed");
    expect(matches(lines[0]!)).toEqual({ ...NONE, clientOwner: true, thumb: true });
    acceptClientError(report("thumb", { route: "/items", reason: "all_failed" }), "anon", deps());
    expect(matches(lines[1]!)).toEqual(NONE);
  });

  it("a stream report with a reason still counts for the owner", () => {
    acceptClientError(report("stream", { reason: "network" }), "owner", deps());
    expect(matches(lines[0]!).clientOwner).toBe(true);
  });

  it("anon lines of every shape match nothing", () => {
    acceptClientError(report("window_error"), "anon", deps());
    acceptClientError(report("action_skew"), "anon", deps());
    for (let i = 0; i < 25; i++) acceptClientError(report("window_error", { digest: `d${i}` }), "anon", deps());
    expect(lines.some((l) => l.includes("client_error=capped caller=anon"))).toBe(true);
    for (const l of lines) expect(matches(l), l).toEqual(NONE);
  });

  it("the owner cap line counts as capped; the dropped and refused lines do not", () => {
    for (let i = 0; i < 61; i++) acceptClientError(report("window_error", { digest: `d${i}` }), "owner", deps());
    t += 11 * 60 * 1000;
    acceptClientError(report("window_error", { digest: "after" }), "owner", deps());
    acceptClientError("not an object", "owner", deps());
    const capped = lines.filter((l) => matches(l).capped);
    expect(capped).toEqual(["portal: client_error=capped caller=owner"]);
    const dropped = lines.find((l) => l.startsWith("portal: client_error=dropped"));
    expect(dropped).toBeDefined();
    expect(matches(dropped!)).toEqual(NONE);
    expect(matches("portal: client_error=refused reason=bad_request cause=bad_body caller=owner")).toEqual(NONE);
  });

  it("a suppressed= repeat of an owner line still matches", () => {
    acceptClientError(report("window_error"), "owner", deps());
    acceptClientError(report("window_error"), "owner", deps()); // swallowed by the 60 s dedup
    t += 61_000;
    acceptClientError(report("window_error"), "owner", deps());
    expect(lines).toHaveLength(2);
    const second = lines[1]!;
    expect(second).toContain("suppressed=");
    expect(matches(second).clientOwner).toBe(true);
  });
});
