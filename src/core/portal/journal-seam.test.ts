import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PORTAL_ERROR_EREs } from "../../../deploy/engine-line-fixtures";
import { closeNewsletterDbs } from "../db/newsletter";
import { clearReadOnlyHandles } from "../db/read-only";
import type { MailTransport } from "../mail/smtp";
import { handleSubscribe } from "../newsletter/door";
import { resetPublicFormWindows } from "./public-form";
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
    // a failed login mail is counted once, by its `send failed` line (OB-346); `result=failed` after it is not a second count
    expect(is("fault", "portal: login_link send failed code=EENVELOPE response=550 command=RCPT")).toBe(true);
    expect(is("fault", "portal: login_link result=failed")).toBe(false);
    expect(is("fault", "portal: login_link db error | SqliteError SQLITE_ERROR")).toBe(true);
  });
});

describe("demo lines against the daily counter EREs (demo-account p2)", () => {
  const E = PORTAL_ERROR_EREs as Record<string, string>;
  const is = (key: string, line: string) => new RegExp(E[key] ?? "(?!)").test(line);

  it("a demo request_error is a request error, named caller=demo, never anon", () => {
    logRequestError(new TypeError("x"), { routeType: "page", routePath: "/items" }, { ...deps(), env: { AI_DIGEST_BUILD_SHA: SHA } }, "demo");
    expect(lines[0]).toContain(" caller=demo ");
    expect(matches(lines[0]!)).toEqual({ ...NONE, requestError: true });
    expect(is("requestAnon", lines[0]!)).toBe(false);
  });

  it("demo client_error, skew, thumb, capped, refused and dropped lines match no owner or anon ERE", () => {
    acceptClientError(report("window_error"), "demo", deps());
    acceptClientError(report("action_skew"), "demo", deps());
    acceptClientError(report("thumb", { route: "/items", reason: "all_failed" }), "demo", deps());
    acceptClientError("not an object", "demo", deps());
    for (let i = 0; i < 32; i++) acceptClientError(report("window_error", { digest: `d${i}` }), "demo", deps());
    flushClientErrorDrops(deps());
    expect(lines.some((l) => l.includes("client_error=capped caller=demo"))).toBe(true);
    expect(lines.some((l) => l.includes("client_error=dropped caller=demo"))).toBe(true);
    for (const l of lines) {
      expect(matches(l), l).toEqual(NONE);
      for (const key of ["requestAnon", "refusedOwner", "droppedOwner"]) expect(is(key, l), `${key}: ${l}`).toBe(false);
    }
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
    "portal: plan_db=error | SqliteError SQLITE_CORRUPT",
    "portal: guests_db=error op=session | SqliteError SQLITE_CORRUPT",
    "portal: guests_db=error op=link | SqliteError SQLITE_ERROR",
    "portal: editions_db=error | TypeError",
    "portal: demo_db=error op=session | SqliteError SQLITE_CORRUPT",
    "portal: demo_db=error op=confirm | SqliteError SQLITE_ERROR",
    "portal: demo_db=unavailable",
    "portal: db=unavailable",
    "portal: login_link db error",
    "portal: login_confirm db error",
    "portal: session_check db error",
    "portal: logout db error",
    "portal: newsletter_db=error | SqliteError SQLITE_BUSY",
    "portal: newsletter_db=error",
    "portal: newsletter_db=unavailable",
    "portal: newsletter_admin=remove result=failed",
    "portal: guest_admin=invite result=failed smtp=421",
    "portal: guest_admin=remove result=failed",
    "portal: source_add result=failed kind=blog",
    "portal: source_remove result=failed kind=channel",
    "portal: login_link send failed code=EENVELOPE response=550 command=RCPT",
    "portal: tester_request=failed smtp=550 stage=rcpt | Error EENVELOPE",
    "portal: demo_request=failed stage=conn | Error ECONNREFUSED",
    "portal: demo_request=failed smtp=421 stage=data | Error EENVELOPE",
    "portal: demo_sample=failed smtp=550 stage=rcpt | Error EENVELOPE",
    "portal: demo_sample=failed reason=store | SqliteError SQLITE_CORRUPT",
    "portal: demo_sample=uncertain stage=conn | Error ETIMEDOUT",
    // an owner-side refusal of the sample (no transport, an unreadable or uncomposable edition file) is a fault
    "portal: demo_sample=refused reason=config",
    "portal: demo_sample=refused reason=file",
    "portal: demo_sample=refused reason=compose",
    "portal: demo_admin=remove result=failed | SqliteError SQLITE_CORRUPT",
    "portal: tester_request=uncertain stage=conn | Error ETIMEDOUT",
    "portal: newsletter_signup=failed smtp=421",
    "portal: newsletter_signup=failed reason=store",
    "portal: newsletter_signup=failed smtp=550 stage=mail | Error EENVELOPE",
    "portal: newsletter_confirm=failed",
    "portal: newsletter_confirm=failed reason=no_root",
    "portal: newsletter_unsubscribe=failed",
    "portal: newsletter_unsubscribe=failed reason=no_root",
    "portal: newsletter_unsubscribe=failed via=page",
    "portal: newsletter_unsubscribe=failed reason=no_root via=one_click",
    "portal: newsletter_unsubscribe=failed reason=no_root+no_one_click_field via=one_click",
    "portal: share_send=failed recipients=2 smtp=550",
    "portal: test_mail=failed recipients=1",
    "portal: settings_save=failed kind=prompt",
    "portal: share_generate=failed reason=error",
    "portal: settings_preview=failed reason=error cause=timeout",
    "portal: manual_request kind=daily result=io",
    "portal: chat_turn=error reason=error suppressed=3 | TypeError",
  ];
  const STATE = [
    "portal: plan_db=unparsed source=chat",
    "portal: plan_db=busy | SQLITE_BUSY",
    "portal: plan_db=unavailable | DB_TOO_NEW",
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
    // a visitor chooses the recipient: a refused one, a refusal, a cap and a busy or absent store are states, never faults (plan-review F4)
    "portal: tester_request=accepted",
    "portal: tester_request=refused reason=bot",
    "portal: tester_request=capped reason=window",
    "portal: tester_request=unavailable reason=config",
    "portal: newsletter_signup=rejected smtp=550",
    // a demo visitor chooses the recipient too: a refused one, a cap, a refusal and a closed door are states
    "portal: demo_request=rejected smtp=550",
    "portal: demo_request=accepted",
    "portal: demo_request=refused reason=disabled",
    "portal: demo_request=refused reason=bot",
    "portal: demo_request=capped reason=contact",
    "portal: demo_request=capped reason=global",
    "portal: demo_request=unavailable reason=config",
    "portal: demo_request=unavailable reason=store",
    // the sample goes to the address the session proved: a cap, a refusal, no edition and a busy store are states
    "portal: demo_sample=sent",
    "portal: demo_sample=capped reason=contact",
    "portal: demo_sample=capped reason=global",
    "portal: demo_sample=refused reason=session",
    "portal: demo_sample=none",
    "portal: demo_sample=busy",
    "portal: demo_admin=remove result=ok",
    "portal: demo_admin=remove result=not_found",
    "portal: demo_admin=remove result=invalid",
    "portal: demo_admin=remove result=busy",
    "portal: newsletter_signup=accepted",
    "portal: newsletter_signup=refused reason=origin",
    "portal: newsletter_signup=capped reason=global",
    "portal: newsletter_signup=unavailable reason=config",
    "portal: newsletter_confirm=ok",
    "portal: newsletter_confirm=busy",
    "portal: newsletter_unsubscribe=busy",
    "portal: newsletter_unsubscribe=unknown reason=no_store",
    "portal: newsletter_confirm=unknown reason=no_store",
    "portal: newsletter_unsubscribe=unknown",
    "portal: newsletter_unsubscribe=busy via=one_click",
    "portal: newsletter_unsubscribe=ok via=one_click",
    "portal: newsletter_unsubscribe=unknown reason=no_store via=page",
    "portal: newsletter_db=busy",
    "portal: demo_db=busy",
    "portal: guest_admin=invite result=sent",
    "portal: source_add result=added kind=blog",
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
  it("`fault` leaves the visitor's own states out: an ended session and a capped sample", () => {
    for (const l of ["portal: demo_sample=refused reason=session", "portal: demo_sample=capped reason=contact"]) expect(is("fault", l), l).toBe(false);
  });
  it("`doorFailed` matches a lost visitor request: a failed or busy unsubscribe, a failed or uncertain tester request", () => {
    for (const l of [
      "portal: newsletter_unsubscribe=failed",
      "portal: newsletter_unsubscribe=failed reason=no_root",
      "portal: newsletter_unsubscribe=failed suppressed=2",
      "portal: newsletter_unsubscribe=busy",
      "portal: newsletter_unsubscribe=failed via=one_click",
      "portal: newsletter_unsubscribe=busy via=one_click",
      "portal: newsletter_unsubscribe=failed reason=no_root via=page",
      "portal: newsletter_unsubscribe=failed reason=no_root+no_one_click_field via=one_click",
      "portal: tester_request=uncertain",
      "portal: tester_request=failed smtp=451 stage=data | Error EENVELOPE",
      "portal: demo_request=failed stage=conn | Error ECONNREFUSED",
      "portal: demo_request=failed smtp=421 stage=data | Error EENVELOPE",
    ]) {
      expect(is("doorFailed", l), l).toBe(true);
    }
    for (const l of [
      "portal: newsletter_unsubscribe=unknown reason=no_store",
      "portal: newsletter_confirm=failed",
      "portal: newsletter_confirm=busy",
      "portal: newsletter_unsubscribe=ok",
      "portal: newsletter_unsubscribe=ok via=one_click",
      "portal: newsletter_unsubscribe=failedx",
      "portal: tester_request=capped",
      "portal: demo_request=rejected smtp=550",
      "portal: demo_request=capped reason=global",
      "portal: demo_request=unavailable reason=store",
      "portal: demo_sample=refused reason=session",
      "portal: demo_sample=capped reason=contact",
    ]) {
      expect(is("doorFailed", l), l).toBe(false);
    }
  });
  it("`originMismatch` matches only a present, different Origin on the two public forms (OB-430: the link doors are not counted)", () => {
    for (const l of [
      "portal: newsletter_signup=refused reason=origin cause=mismatch",
      "portal: tester_request=refused reason=origin cause=mismatch",
      "portal: tester_request=refused reason=origin cause=mismatch suppressed=2",
      "portal: newsletter_signup=refused reason=origin cause=mismatch via=page",
      "portal: demo_request=refused reason=origin cause=mismatch",
    ]) {
      expect(is("originMismatch", l), l).toBe(true);
    }
    for (const l of [
      "portal: newsletter_signup=refused reason=origin cause=absent",
      "portal: tester_request=refused reason=origin cause=null",
      "portal: demo_request=refused reason=origin cause=absent",
      "portal: demo_request=refused reason=origin cause=null",
      "portal: demo_request=refused reason=origin",
      "portal: tester_request=refused reason=origin",
      "portal: newsletter_unsubscribe=refused reason=origin",
      "portal: newsletter_confirm=refused reason=origin cause=absent",
      "portal: newsletter_unsubscribe=refused reason=origin cause=null",
      "portal: newsletter_admin=refused reason=origin cause=mismatch",
      "portal: newsletter_confirm=refused reason=origin cause=mismatch",
      "portal: newsletter_unsubscribe=refused reason=origin cause=mismatch",
      "portal: newsletter_unsubscribe=refused reason=origin cause=mismatch via=one_click",
    ]) {
      expect(is("originMismatch", l), l).toBe(false);
    }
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

describe("the public sign-up door's real lines against the fault ERE (newsletter-signup, plan-review F4)", () => {
  const fault = (line: string) => new RegExp(PORTAL_ERROR_EREs.fault).test(line);
  const PUBLIC = "https://portal.invalid";
  let root: string;
  const logged: string[] = [];
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "newsletter-seam-"));
    logged.length = 0;
    resetPortalLog();
    resetPublicFormWindows();
    for (const m of ["log", "error", "warn", "info"] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(" ")));
  });
  afterEach(() => {
    closeNewsletterDbs();
    clearReadOnlyHandles();
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });
  async function signup(email: string, failure: unknown): Promise<void> {
    const tasks: Array<() => Promise<void>> = [];
    const transport = { sendMail: async () => { throw failure; } } as unknown as MailTransport;
    const env = { AI_DIGEST_ROOT: root, PORTAL_PUBLIC_URL: PUBLIC, SMTP_HOST: "127.0.0.1", SMTP_PORT: "2525", SMTP_USER: "u", SMTP_PASS: "p", MAIL_FROM: "f@sender.invalid" };
    const req = new Request("http://127.0.0.1:3100/api/newsletter/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json", origin: PUBLIC },
      body: JSON.stringify({ email, consent: true, website: "" }),
    });
    await handleSubscribe(req, { env, now: () => new Date("2026-11-29T10:00:00Z"), schedule: (t) => void tasks.push(t), transport });
    while (tasks.length > 0) await tasks.shift()!();
  }

  it("a recipient the relay refuses logs `rejected`, which the counter never counts; a transport fault logs `failed`, which it does", async () => {
    await signup("zzseam-1@reader.invalid", Object.assign(new Error("550 no such user"), { responseCode: 550, command: "RCPT TO", code: "EENVELOPE" }));
    const rejected = logged.filter((l) => l.startsWith("portal: newsletter_signup=") && !l.includes("=accepted"));
    expect(rejected).toEqual(["portal: newsletter_signup=rejected smtp=550"]);
    expect(rejected.some(fault)).toBe(false);
    logged.length = 0;
    await signup("zzseam-2@reader.invalid", Object.assign(new Error("535 bad creds"), { responseCode: 535, command: "AUTH PLAIN", code: "EAUTH" }));
    const failed = logged.filter((l) => l.startsWith("portal: newsletter_signup=") && !l.includes("=accepted"));
    expect(failed).toEqual(["portal: newsletter_signup=failed smtp=535 stage=auth | Error EAUTH"]);
    expect(failed.every(fault)).toBe(true);
    expect(logged.join("\n")).not.toContain("example");
  });
});
