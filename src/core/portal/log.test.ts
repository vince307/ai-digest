import { beforeEach, describe, expect, it, vi } from "vitest";
import { StoreFault } from "../chat/guards";
import { describeDbError, flushPortalLog, logConfigProblems, portalLog, resetPortalLog, seenSize } from "./log";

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
    expect(describeDbError("string secret")).toBe("NonError");
  });
});

describe("describeDbError cause walk", () => {
  const sqlite = (code: string) => Object.assign(new Error("x /srv/secret a@b.invalid"), { name: "SqliteError", code });
  const wrap = (cause: unknown) => new Error("wrapper a@b.invalid", { cause });
  it("names the first coded error of a 3-level chain", () => {
    expect(describeDbError(wrap(wrap(sqlite("SQLITE_NOTADB"))))).toBe("SqliteError SQLITE_NOTADB");
  });
  it("takes the first error of an AggregateError", () => {
    const agg = new AggregateError([sqlite("ECONNREFUSED"), sqlite("ETIMEDOUT")], "all failed /srv/secret");
    expect(describeDbError(agg)).toBe("SqliteError ECONNREFUSED");
  });
  it("stops after 5 links", () => {
    let e: unknown = sqlite("SQLITE_BUSY");
    for (let i = 0; i < 5; i++) e = wrap(e); // coded error is link 6
    expect(describeDbError(e)).toBe("Error");
    let ok: unknown = sqlite("SQLITE_BUSY");
    for (let i = 0; i < 4; i++) ok = wrap(ok); // link 5
    expect(describeDbError(ok)).toBe("SqliteError SQLITE_BUSY");
  });
  it("a coded top keeps its own code; a non-Error throw is NonError", () => {
    expect(describeDbError(Object.assign(wrap(sqlite("SQLITE_BUSY")), { code: "MIGRATION_FAILED" }))).toBe("Error MIGRATION_FAILED");
    expect(describeDbError(undefined)).toBe("NonError");
  });
  it("without a coded link a generic Error reads as its first non-generic link", () => {
    expect(describeDbError(wrap(new TypeError("m")))).toBe("TypeError");
  });
  it("never lets a message, address or path through", () => {
    const line = describeDbError(wrap(wrap(sqlite("SQLITE_NOTADB"))));
    expect(line).not.toMatch(/secret|@|\//);
  });
});

describe("describeDbError cause identity", () => {
  const sqlite = (code: string) => Object.assign(new Error("x"), { name: "SqliteError", code });
  it("a StoreFault logs its cause's name and code", () => {
    expect(describeDbError(new StoreFault("usage", sqlite("SQLITE_BUSY")))).toBe("SqliteError SQLITE_BUSY");
  });
  it("never shows a URL in the cause message, and a non-Error cause stays Error", () => {
    const cause = Object.assign(new Error("https://secret.example/x"), { name: "SqliteError", code: "SQLITE_BUSY" });
    expect(describeDbError(new StoreFault("usage", cause))).not.toContain("secret");
    expect(describeDbError(new StoreFault("usage", "boom"))).toBe("NonError");
  });
  it("a coded top error keeps its own code, a coded cause below a specific top is named", () => {
    expect(describeDbError(Object.assign(new Error("m", { cause: sqlite("SQLITE_BUSY") }), { code: "MIGRATION_FAILED" }))).toBe("Error MIGRATION_FAILED");
    expect(describeDbError(new TypeError("fetch failed", { cause: sqlite("SQLITE_BUSY") }))).toBe("SqliteError SQLITE_BUSY");
    const deep = new StoreFault("usage", new Error("mid", { cause: sqlite("SQLITE_BUSY") }));
    expect(describeDbError(deep)).toBe("SqliteError SQLITE_BUSY");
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

describe("suppressed= (OB-237)", () => {
  it("adds the count of swallowed repeats to the next emission, before the tail", () => {
    portalLog("request_error", { detail: "route=render", tail: "TypeError" }, deps());
    portalLog("request_error", { detail: "route=render", tail: "TypeError" }, deps());
    portalLog("request_error", { detail: "route=render", tail: "TypeError" }, deps());
    clock += 61_000;
    portalLog("request_error", { detail: "route=render", tail: "TypeError" }, deps());
    expect(lines).toEqual([
      "portal: request_error route=render | TypeError",
      "portal: request_error route=render suppressed=2 | TypeError",
    ]);
  });

  it("appends to a tail-less line, and resets after printing", () => {
    portalLog("client_error", { detail: "kind=boundary" }, deps());
    portalLog("client_error", { detail: "kind=boundary" }, deps());
    clock += 61_000;
    portalLog("client_error", { detail: "kind=boundary" }, deps());
    clock += 61_000;
    portalLog("client_error", { detail: "kind=boundary" }, deps());
    expect(lines).toEqual([
      "portal: client_error kind=boundary",
      "portal: client_error kind=boundary suppressed=1",
      "portal: client_error kind=boundary",
    ]);
  });

  it("dedup is unchanged: a repeat inside the window prints nothing", () => {
    portalLog("x", { detail: "a" }, deps());
    portalLog("x", { detail: "a" }, deps());
    expect(lines).toHaveLength(1);
  });
});

describe("repeats= and flush (OB-261)", () => {
  const A = "a-event";
  it("an expired key with swallowed repeats is flushed as repeats=<n> before the next line", () => {
    for (let i = 0; i < 3; i++) portalLog(A, { detail: "x=1", tail: "T" }, deps());
    expect(lines).toEqual(["portal: a-event x=1 | T"]);
    clock += 61_000;
    portalLog("b-event", {}, deps());
    expect(lines).toEqual(["portal: a-event x=1 | T", "portal: a-event x=1 repeats=2 | T", "portal: b-event"]);
    expect(seenSize()).toBe(1);
  });

  it("a repeat after the window still prints suppressed=<n> (the current key is not swept)", () => {
    for (let i = 0; i < 3; i++) portalLog(A, {}, deps());
    clock += 61_000;
    portalLog(A, {}, deps());
    expect(lines).toEqual(["portal: a-event", "portal: a-event suppressed=2"]);
  });

  it("an evicted key with a pending count prints its repeats= line", () => {
    portalLog(A, {}, deps());
    portalLog(A, {}, deps());
    for (let i = 0; i < 256; i++) portalLog(`k${i}`, {}, deps());
    expect(lines).toContain("portal: a-event repeats=1");
  });

  it("flushPortalLog prints every pending count once", () => {
    portalLog(A, {}, deps());
    portalLog(A, {}, deps());
    portalLog("b-event", { detail: "d=1" }, deps());
    portalLog("b-event", { detail: "d=1" }, deps());
    portalLog("b-event", { detail: "d=1" }, deps());
    lines.length = 0;
    flushPortalLog(deps());
    expect(lines.sort()).toEqual(["portal: a-event repeats=1", "portal: b-event d=1 repeats=2"]);
    lines.length = 0;
    flushPortalLog(deps());
    expect(lines).toEqual([]);
  });

  it("state is shared between module instances (globalThis slot)", async () => {
    portalLog(A, {}, deps());
    portalLog(A, {}, deps());
    portalLog(A, {}, deps());
    vi.resetModules();
    const other = await import("./log");
    lines.length = 0;
    other.flushPortalLog(deps());
    expect(lines).toEqual(["portal: a-event repeats=2"]);
  });
});
