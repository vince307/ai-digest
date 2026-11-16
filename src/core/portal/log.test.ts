import { beforeEach, describe, expect, it } from "vitest";
import { describeDbError, logConfigProblems, portalLog, resetPortalLog, seenSize } from "./log";

let lines: string[];
let clock: number;
const deps = () => ({ now: () => new Date(clock), logError: (l: string) => void lines.push(l) });

beforeEach(() => {
  resetPortalLog();
  lines = [];
  clock = Date.parse("2026-11-13T10:00:00Z");
});

describe("describeDbError", () => {
  it("prints the error name and a well-formed code, never the message", () => {
    const e = Object.assign(new Error("secret message /srv/path"), { code: "SQLITE_CANTOPEN", name: "SqliteError" });
    expect(describeDbError(e)).toBe("SqliteError SQLITE_CANTOPEN");
  });
  it("drops a code that is not UPPER_SNAKE, and a non-error", () => {
    expect(describeDbError(Object.assign(new Error("x"), { code: "bad code=secret" }))).toBe("Error");
    expect(describeDbError("string secret")).toBe("Error");
  });
});

describe("portalLog", () => {
  it("formats event, detail and the error name and code", () => {
    portalLog("login_link db error", { detail: "a=1", error: Object.assign(new Error("m"), { code: "DB_TOO_NEW" }) }, deps());
    expect(lines).toEqual(["portal: login_link db error a=1 | Error DB_TOO_NEW"]);
  });
  it("suppresses the same key within 60 s and lets it through after", () => {
    portalLog("db=unavailable", {}, deps());
    clock += 59_000;
    portalLog("db=unavailable", {}, deps());
    expect(lines).toHaveLength(1);
    clock += 2_000;
    portalLog("db=unavailable", {}, deps());
    expect(lines).toHaveLength(2);
  });
  it("dedup: false logs every call and stores no key", () => {
    for (let i = 0; i < 3; i++) portalLog("chat_turn=complete", { detail: "reason=none", dedup: false }, deps());
    expect(lines).toHaveLength(3);
    expect(seenSize()).toBe(0);
  });
  it("different keys do not suppress each other; never throws", () => {
    portalLog("a", {}, deps());
    portalLog("b", {}, deps());
    expect(lines).toHaveLength(2);
    expect(() => portalLog("c", {}, { now: deps().now, logError: () => { throw new Error("sink"); } })).not.toThrow();
  });
});

describe("logConfigProblems", () => {
  it("prints sorted names only and is deduped", () => {
    logConfigProblems(["SMTP_PASS", "PORTAL_LOGIN_EMAIL"], deps());
    logConfigProblems(["SMTP_PASS", "PORTAL_LOGIN_EMAIL"], deps());
    expect(lines).toEqual(["portal: config missing or invalid: PORTAL_LOGIN_EMAIL,SMTP_PASS"]);
  });
});

describe("portalLog bound", () => {
  it("keeps the dedup map bounded after many distinct keys", () => {
    for (let i = 0; i < 2000; i++) portalLog(`event ${i}`, {}, deps());
    expect(seenSize()).toBeLessThanOrEqual(256);
  });
});
