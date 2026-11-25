import { describe, expect, it } from "vitest";
import { callerFromCookieHeader } from "./caller";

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
});
