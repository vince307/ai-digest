import { describe, expect, it } from "vitest";
import { callerFromCookieHeader } from "./caller";
import { demoCookieName, guestCookieName, sessionCookieName } from "./config";

describe("callerFromCookieHeader", () => {
  it("is owner for the plain session cookie name", () => {
    expect(callerFromCookieHeader("a=b; ai_digest_session=tok")).toBe("owner");
  });
  it("is owner for the secure session cookie name", () => {
    expect(callerFromCookieHeader("__Host-ai_digest_session=tok")).toBe("owner");
  });
  it("is anon for an empty value, another cookie, no header or an array", () => {
    expect(callerFromCookieHeader("ai_digest_session=")).toBe("anon");
    expect(callerFromCookieHeader("ai_digest_session_x=1; other=2")).toBe("anon");
    expect(callerFromCookieHeader(undefined)).toBe("anon");
    expect(callerFromCookieHeader(["ai_digest_session=tok"])).toBe("anon");
  });

  it("is guest for either guest cookie name", () => {
    expect(callerFromCookieHeader(`a=b; ${guestCookieName(false)}=tok`)).toBe("guest");
    expect(callerFromCookieHeader(`${guestCookieName(true)}=tok`)).toBe("guest");
    expect(guestCookieName(false)).not.toBe(sessionCookieName(false));
    expect(guestCookieName(true)).not.toBe(sessionCookieName(true));
  });
  it("the owner cookie wins over a guest cookie, in either order", () => {
    expect(callerFromCookieHeader(`${guestCookieName(false)}=g; ${sessionCookieName(false)}=o`)).toBe("owner");
    expect(callerFromCookieHeader(`${sessionCookieName(true)}=o; ${guestCookieName(true)}=g`)).toBe("owner");
  });
  it("an empty guest cookie is anon, an empty owner cookie beside a guest one is guest", () => {
    expect(callerFromCookieHeader(`${guestCookieName(false)}=`)).toBe("anon");
    expect(callerFromCookieHeader(`${sessionCookieName(false)}=; ${guestCookieName(false)}=g`)).toBe("guest");
  });

  it("is demo for either demo cookie name, and the three names differ", () => {
    expect(callerFromCookieHeader(`a=b; ${demoCookieName(false)}=tok`)).toBe("demo");
    expect(callerFromCookieHeader(`${demoCookieName(true)}=tok`)).toBe("demo");
    expect(new Set([demoCookieName(false), guestCookieName(false), sessionCookieName(false)]).size).toBe(3);
    expect(new Set([demoCookieName(true), guestCookieName(true), sessionCookieName(true)]).size).toBe(3);
    expect(demoCookieName(true)).toBe("__Host-ai_digest_demo");
    expect(demoCookieName(false)).toBe("ai_digest_demo");
  });
  it("owner beats guest beats demo, in any order", () => {
    expect(callerFromCookieHeader(`${demoCookieName(false)}=d; ${sessionCookieName(false)}=o`)).toBe("owner");
    expect(callerFromCookieHeader(`${demoCookieName(false)}=d; ${guestCookieName(false)}=g`)).toBe("guest");
    expect(callerFromCookieHeader(`${guestCookieName(false)}=g; ${demoCookieName(false)}=d`)).toBe("guest");
    expect(callerFromCookieHeader(`${demoCookieName(false)}=`)).toBe("anon");
  });
});
