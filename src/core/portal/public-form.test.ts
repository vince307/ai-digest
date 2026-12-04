import { beforeEach, describe, expect, it } from "vitest";
import { honeypotFilled, originAllowed, originCause, readBoundedBody, resetPublicFormWindows, windowAllows } from "./public-form";

const URL_ = "https://portal.invalid";
const req = (body: string, headers: Record<string, string> = {}) =>
  new Request("http://x/", { method: "POST", body, headers });

describe("readBoundedBody", () => {
  it("returns the text up to the cap and null past it", async () => {
    expect(await readBoundedBody(req("abc"), 10)).toBe("abc");
    expect(await readBoundedBody(req("x".repeat(11)), 10)).toBeNull();
    expect(await readBoundedBody(req("x".repeat(10)), 10)).toBe("x".repeat(10));
  });
  it("trusts a declared length above the cap without reading", async () => {
    expect(await readBoundedBody(req("a", { "content-length": "5000" }), 10)).toBeNull();
  });
  it("counts a chunked body while streaming", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new TextEncoder().encode("12345678"));
        c.enqueue(new TextEncoder().encode("12345678"));
        c.close();
      },
    });
    const r = new Request("http://x/", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    expect(await readBoundedBody(r, 10)).toBeNull();
  });
});

describe("originAllowed", () => {
  it("sign-up (required): only the portal's own origin", () => {
    expect(originAllowed(URL_, URL_, { required: true })).toBe(true);
    expect(originAllowed(null, URL_, { required: true })).toBe(false);
    expect(originAllowed("null", URL_, { required: true })).toBe(false);
    expect(originAllowed("https://evil.invalid", URL_, { required: true })).toBe(false);
    expect(originAllowed("http://portal.invalid", URL_, { required: true })).toBe(false);
    expect(originAllowed("https://portal.invalid.evil.invalid", URL_, { required: true })).toBe(false);
  });
  it("door (not required): own origin, missing and the literal null pass; any other origin is refused (F1)", () => {
    expect(originAllowed(URL_, URL_, { required: false })).toBe(true);
    expect(originAllowed(null, URL_, { required: false })).toBe(true);
    expect(originAllowed("null", URL_, { required: false })).toBe(true);
    expect(originAllowed("https://evil.invalid", URL_, { required: false })).toBe(false);
    expect(originAllowed("", URL_, { required: false })).toBe(false);
  });
  it("compares with the origin of a configured URL that has a trailing slash", () => {
    expect(originAllowed("https://portal.invalid", "https://portal.invalid/", { required: true })).toBe(true);
  });
  it("an unparseable public URL allows nothing", () => {
    expect(originAllowed("https://portal.invalid", "not a url", { required: true })).toBe(false);
  });
});

describe("originCause", () => {
  it("tells an absent and a null header from a present, different origin", () => {
    expect(originCause(null, URL_)).toBe("absent");
    expect(originCause("null", URL_)).toBe("null");
    expect(originCause(URL_, URL_)).toBe("ok");
    expect(originCause("https://www.portal.invalid", URL_)).toBe("mismatch");
    expect(originCause("http://portal.invalid", URL_)).toBe("mismatch");
    expect(originCause("", URL_)).toBe("mismatch");
  });
  it("an unparsable public URL answers mismatch for a present header", () => {
    expect(originCause("https://portal.invalid", "not a url")).toBe("mismatch");
  });
  it("originAllowed stays consistent with the cause for both modes", () => {
    for (const header of [null, "null", URL_, "https://evil.invalid", ""]) {
      const c = originCause(header, URL_);
      expect(originAllowed(header, URL_, { required: true })).toBe(c === "ok");
      expect(originAllowed(header, URL_, { required: false })).toBe(c !== "mismatch");
    }
    expect(originAllowed(null, "not a url", { required: false })).toBe(false);
  });
});

describe("windowAllows", () => {
  beforeEach(() => resetPublicFormWindows());
  it("allows 10 sign-ups per 10 minutes and refuses the 11th, then recovers", () => {
    for (let i = 0; i < 10; i++) expect(windowAllows("newsletter", 1000 + i)).toBe(true);
    expect(windowAllows("newsletter", 2000)).toBe(false);
    expect(windowAllows("newsletter", 1000 + 10 * 60_000 + 11)).toBe(true);
  });
  it("allows 60 door calls per 10 minutes, counted apart from the sign-up", () => {
    for (let i = 0; i < 60; i++) expect(windowAllows("newsletter_door", 5 + i)).toBe(true);
    expect(windowAllows("newsletter_door", 500)).toBe(false);
    expect(windowAllows("newsletter", 500)).toBe(true);
  });
  it("a refused call is not counted", () => {
    for (let i = 0; i < 10; i++) windowAllows("newsletter", 100);
    for (let i = 0; i < 50; i++) windowAllows("newsletter", 101);
    expect(windowAllows("newsletter", 100 + 10 * 60_000 + 1)).toBe(true);
  });
});

describe("windowAllows tester (S-09)", () => {
  beforeEach(() => resetPublicFormWindows());
  const HOUR = 60 * 60_000;
  it("allows 5 per 60 minutes, refuses the 6th, reopens after the hour", () => {
    for (let i = 0; i < 5; i++) expect(windowAllows("tester", 1000 + i * 1000)).toBe(true);
    expect(windowAllows("tester", 20 * 60_000)).toBe(false);
    expect(windowAllows("tester", 1000 + HOUR - 1)).toBe(false);
    expect(windowAllows("tester", 1000 + HOUR)).toBe(true);
  });
  it("a refused call is not counted and the kind is apart from the newsletter", () => {
    for (let i = 0; i < 5; i++) windowAllows("tester", 100);
    for (let i = 0; i < 20; i++) windowAllows("tester", 101);
    expect(windowAllows("newsletter", 102)).toBe(true);
    expect(windowAllows("tester", 100 + HOUR)).toBe(true);
  });
  it("reset clears the tester window", () => {
    for (let i = 0; i < 5; i++) windowAllows("tester", 100);
    resetPublicFormWindows();
    expect(windowAllows("tester", 101)).toBe(true);
  });
  it("a slot from an older shape (hot reload) gets the missing kind", () => {
    const g = globalThis as unknown as Record<symbol, unknown>;
    g[Symbol.for("ai-digest.portal.public-form")] = { newsletter: [], newsletter_door: [] };
    expect(windowAllows("tester", 1)).toBe(true);
  });
});

describe("windowAllows demo", () => {
  beforeEach(() => resetPublicFormWindows());
  const TEN = 10 * 60_000;
  it("allows 10 per 10 minutes, refuses the 11th, reopens after the window", () => {
    for (let i = 0; i < 10; i++) expect(windowAllows("demo", 1000 + i * 1000)).toBe(true);
    expect(windowAllows("demo", 60_000)).toBe(false);
    expect(windowAllows("demo", 1000 + TEN - 1)).toBe(false);
    expect(windowAllows("demo", 1000 + TEN)).toBe(true);
  });
  it("a refused call is not counted and the kind is apart from the others", () => {
    for (let i = 0; i < 10; i++) windowAllows("demo", 100);
    for (let i = 0; i < 20; i++) windowAllows("demo", 101);
    expect(windowAllows("newsletter", 102)).toBe(true);
    expect(windowAllows("tester", 102)).toBe(true);
    expect(windowAllows("demo", 100 + TEN)).toBe(true);
  });
  it("reset clears the demo window; an older slot shape gets the missing kind", () => {
    for (let i = 0; i < 10; i++) windowAllows("demo", 100);
    resetPublicFormWindows();
    expect(windowAllows("demo", 101)).toBe(true);
    const g = globalThis as unknown as Record<symbol, unknown>;
    g[Symbol.for("ai-digest.portal.public-form")] = { newsletter: [], newsletter_door: [], tester: [] };
    expect(windowAllows("demo", 1)).toBe(true);
  });
});

describe("honeypotFilled", () => {
  it.each([["bot.invalid", true], [" x ", true], [1, true], [true, true], [{}, true]])("%j is filled", (v, want) => {
    expect(honeypotFilled(v)).toBe(want);
  });
  it.each([[undefined], [null], [""], ["   "]])("%j is empty", (v) => {
    expect(honeypotFilled(v)).toBe(false);
  });
});
