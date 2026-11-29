import { describe, expect, it } from "vitest";
import { composeInviteMail } from "./invite-mail";

const link = "https://portal.invalid/login/verify?token=abc_DEF-123";

describe("composeInviteMail", () => {
  it("has the Polish subject and the link in both parts", () => {
    const m = composeInviteMail({ link, expiresAt: "2026-12-05T10:00:00.000Z" });
    expect(m.subject).toBe("AI Digest — zaproszenie");
    expect(m.text).toContain(link);
    expect(m.html).toContain(`href="${link}"`);
    expect(m.html).toContain("<!doctype html>");
  });

  it("names the expiry as a Warsaw calendar date", () => {
    // 23:30 UTC on 5 December is already 6 December in Warsaw (UTC+1).
    const m = composeInviteMail({ link, expiresAt: "2026-12-05T23:30:00.000Z" });
    expect(m.text).toContain("6 grudnia 2026");
    expect(m.html).toContain("6 grudnia 2026");
    expect(m.text).not.toContain("5 grudnia 2026");
  });

  it("says the link works once and that later logins go through /login, with no owner address", () => {
    const m = composeInviteMail({ link, expiresAt: "2026-12-05T10:00:00.000Z" });
    expect(m.text).toMatch(/tylko raz/);
    expect(m.text).toContain("/login");
    expect(m.text).not.toContain("@");
    expect(m.html).not.toContain("@");
  });

  it("escapes the link in the HTML", () => {
    const m = composeInviteMail({ link: 'https://portal.invalid/x?a="><script>&b=1', expiresAt: "2026-12-05T10:00:00.000Z" });
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&quot;&gt;&lt;script&gt;&amp;b=1");
  });
});
