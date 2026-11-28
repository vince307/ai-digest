import { beforeEach, describe, expect, it } from "vitest";
import { PORTAL_ERROR_EREs } from "../../../deploy/engine-line-fixtures";
import { acceptClientError, flushClientErrorDrops, resetClientErrorLimits } from "./client-error";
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

describe("guest lines against the daily counter EREs (guest-access p3)", () => {
  const E = PORTAL_ERROR_EREs as Record<string, string>;
  const is = (key: string, line: string) => new RegExp(E[key] ?? "(?!)").test(line);

  it("a guest request_error is counted as a request error and is not anon", () => {
    logRequestError(new TypeError("x"), { routeType: "action", routePath: "/items" }, { ...deps(), env: { AI_DIGEST_BUILD_SHA: SHA } }, "guest");
    expect(lines[0]).toContain(" caller=guest ");
    expect(matches(lines[0]!)).toEqual({ ...NONE, requestError: true });
    expect(is("requestAnon", lines[0]!)).toBe(false);
  });

  it("guest client_error, skew, thumb, capped, refused and dropped lines match no owner or anon ERE", () => {
    acceptClientError(report("window_error"), "guest", deps());
    acceptClientError(report("action_skew"), "guest", deps());
    acceptClientError(report("thumb", { route: "/items", reason: "all_failed" }), "guest", deps());
    acceptClientError("not an object", "guest", deps());
    for (let i = 0; i < 32; i++) acceptClientError(report("window_error", { digest: `d${i}` }), "guest", deps());
    flushClientErrorDrops(deps());
    expect(lines.some((l) => l.includes("client_error=capped caller=guest"))).toBe(true);
    expect(lines.some((l) => l.includes("client_error=refused") && l.includes("caller=guest"))).toBe(true);
    expect(lines.some((l) => l.includes("client_error=dropped caller=guest"))).toBe(true);
    for (const l of lines) {
      expect(matches(l), l).toEqual(NONE);
      for (const key of ["requestAnon", "refusedOwner", "droppedOwner"]) expect(is(key, l), `${key}: ${l}`).toBe(false);
    }
  });

  it("the guest login lines never match a fault or owner ERE (ignored, throttled, role=guest)", () => {
    for (const l of [
      "portal: login_link result=ignored role=none",
      "portal: login_link result=throttled role=guest",
      "portal: login_link result=sent role=guest",
      "portal: login_confirm result=ok role=guest",
    ]) {
      expect(is("fault", l), l).toBe(false);
      expect(matches(l), l).toEqual(NONE);
    }
    expect(is("fault", "portal: login_link send failed code=EENVELOPE response=550 command=RCPT")).toBe(false);
    expect(is("fault", "portal: login_link db error | SqliteError SQLITE_ERROR")).toBe(true);
  });
});

describe("portal lines against the new counter EREs (portal-error-counting p3)", () => {
  const E = PORTAL_ERROR_EREs as Record<string, string>;
  const is = (key: string, line: string) => new RegExp(E[key] ?? "(?!)").test(line);
  const FAULTS = [
    "portal: chat_turn=error reason=error | TypeError",
    "portal: chat_turn=error reason=auth",
    "portal: chat_turn=error reason=error cause=timeout tokens=-",
    "portal: chat_db=error | SqliteError SQLITE_BUSY",
    "portal: share_db=error",
    "portal: settings_db=error | Error",
    "portal: usage_db=error",
    "portal: engine_db=error",
    "portal: db=unavailable",
    "portal: login_link db error",
    "portal: login_confirm db error",
    "portal: session_check db error",
    "portal: logout db error",
    "portal: share_send=failed recipients=2 smtp=550",
    "portal: test_mail=failed recipients=1",
    "portal: settings_save=failed kind=prompt",
    "portal: share_generate=failed reason=error",
    "portal: settings_preview=failed reason=error cause=timeout",
    "portal: manual_request kind=daily result=io",
    "portal: chat_turn=error reason=error suppressed=3 | TypeError",
  ];
  const STATE = [
    "portal: engine_db=busy",
    "portal: engine_db=unavailable code=DB_TOO_OLD",
    "portal: settings_db=recipients",
    "portal: settings_db=dangling_active kind=summarise",
    "portal: share_send=partial recipients=3 accepted=2 rejected=1",
    "portal: share_send=uncertain recipients=1",
    "portal: share_send=cap recipients=0",
    "portal: share_send=refused recipients=0",
    "portal: share_send=busy recipients=0",
    "portal: chat_turn=paused reason=limit",
    "portal: chat_turn=stopped reason=stopped",
    "portal: chat_turn=interrupted reason=x",
    "portal: share_generate=failed reason=model",
    "portal: manual_request kind=daily result=ok",
    // a word that only starts like a fault word stays out (the `( |$)` anchor)
    "portal: chat_turn=errors",
    "portal: manual_request kind=daily result=iox",
  ];

  it("every allow-listed fault line matches `fault`", () => {
    for (const l of FAULTS) expect(is("fault", l), l).toBe(true);
  });
  it("state words stay out of `fault`", () => {
    for (const l of STATE) expect(is("fault", l), l).toBe(false);
  });
  it("owner/anon request_error, owner refusals, dropped, stops and starts match their own ERE", () => {
    logRequestError(new TypeError("x"), { routeType: "action", routePath: "/s" }, { ...deps(), env: { AI_DIGEST_BUILD_SHA: SHA }, caller: "anon" } as never);
    const anon = "portal: request_error route=action path=/s digest=none tag=0b9e7d6c5a43 caller=anon | TypeError";
    expect(is("requestAnon", anon)).toBe(true);
    expect(is("requestAnon", "portal: request_error route=action path=/s digest=none caller=owner | TypeError")).toBe(false);
    expect(is("requestAnon", REQ_OLD)).toBe(false);
    expect(is("refusedOwner", "portal: client_error=refused reason=bad_request cause=bad_body caller=owner")).toBe(true);
    expect(is("refusedOwner", "portal: client_error=refused reason=bad_request caller=anon")).toBe(false);
    expect(is("droppedOwner", "portal: client_error=dropped caller=owner dropped=7")).toBe(true);
    expect(is("droppedOwner", "portal: client_error=dropped caller=anon dropped=7")).toBe(false);
    expect(is("restart", "portal: stopped exit=137 oom=true health_streak=0 result=x")).toBe(true);
    expect(is("restart", "portal: stopped exit=unknown oom=false")).toBe(false);
    expect(is("oom", "portal: stopped exit=137 oom=true health_streak=0")).toBe(true);
    expect(is("oom", "portal: stopped exit=137 oom=false health_streak=0")).toBe(false);
    expect(is("start", "portal: start tag=3fa1c2d4e5b6 manual=mounted")).toBe(true);
    expect(is("start", "portal: start config=ok build=none")).toBe(false);
  });
});
const REQ_OLD = "portal: request_error route=action path=/s digest=1 | TypeError";
