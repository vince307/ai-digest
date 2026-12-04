import { describe, expect, it } from "vitest";
import { demoEnabled, readPortalConfig, readSessionConfig, sessionCookieName } from "./config";

const BASE = {
  SMTP_HOST: "smtp.example.test",
  SMTP_PORT: "587",
  SMTP_USER: "robot-user",
  SMTP_PASS: "p4ss-w0rd-Secret",
  MAIL_FROM: "digest@example.test",
  PORTAL_LOGIN_EMAIL: "owner@example.test",
  PORTAL_PUBLIC_URL: "https://portal.example.test",
  AI_DIGEST_ROOT: "/srv/x",
};

describe("readPortalConfig", () => {
  it("reads the transport, the login address and the public url without MAIL_TO", () => {
    const r = readPortalConfig(BASE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.config.loginEmail).toBe("owner@example.test");
    expect(r.config.publicUrl).toBe("https://portal.example.test");
    expect(r.config.secureCookie).toBe(true);
    expect(r.config.transport.host).toBe("smtp.example.test");
    expect(r.config.transport).not.toHaveProperty("to");
  });

  it("names every missing variable, values never", () => {
    const r = readPortalConfig({});
    expect(r).toEqual({
      ok: false,
      problems: [
        "SMTP_HOST",
        "SMTP_PORT",
        "SMTP_USER",
        "SMTP_PASS",
        "MAIL_FROM",
        "PORTAL_LOGIN_EMAIL",
        "PORTAL_PUBLIC_URL",
      ],
    });
  });

  it.each(["a@b.c,d@e.f", "a b@c.d", "a@b@c", "nobody"])("names PORTAL_LOGIN_EMAIL for %j", (v) => {
    expect(readPortalConfig({ ...BASE, PORTAL_LOGIN_EMAIL: v })).toEqual({
      ok: false,
      problems: ["PORTAL_LOGIN_EMAIL"],
    });
  });

  it.each([
    "http://portal.example.test",
    "ftp://portal.example.test",
    "https://portal.example.test/app",
    "https://user:pw@portal.example.test",
    "https://portal.example.test/?q=1",
    "portal.example.test",
    "http://127.0.0.1.evil.test",
  ])("names PORTAL_PUBLIC_URL for %j", (v) => {
    const r = readPortalConfig({ ...BASE, PORTAL_PUBLIC_URL: v });
    expect(r).toEqual({ ok: false, problems: ["PORTAL_PUBLIC_URL"] });
    expect(JSON.stringify(r)).not.toContain("evil");
  });

  it.each(["https://portal.example.test", "https://portal.example.test/", "http://127.0.0.1:3102", "http://localhost:3102", "http://localhost"])(
    "accepts %s",
    (v) => {
      const r = readPortalConfig({ ...BASE, PORTAL_PUBLIC_URL: v });
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.config.publicUrl.endsWith("/")).toBe(false);
    },
  );

  it("secureCookie is false for the loopback http origins", () => {
    const r = readPortalConfig({ ...BASE, PORTAL_PUBLIC_URL: "http://127.0.0.1:3102" });
    expect(r.ok && r.config.secureCookie).toBe(false);
  });
});

describe("readSessionConfig and sessionCookieName", () => {
  it("needs only the root and the public url, never the SMTP names", () => {
    const r = readSessionConfig({ AI_DIGEST_ROOT: "/srv/x", PORTAL_PUBLIC_URL: "https://portal.example.test" });
    expect(r).toEqual({ ok: true, config: { publicUrl: "https://portal.example.test", secureCookie: true } });
    expect(readSessionConfig({})).toEqual({ ok: false, problems: ["AI_DIGEST_ROOT", "PORTAL_PUBLIC_URL"] });
    expect(readSessionConfig({ AI_DIGEST_ROOT: " ", PORTAL_PUBLIC_URL: "https://portal.example.test" })).toEqual({
      ok: false,
      problems: ["AI_DIGEST_ROOT"],
    });
    expect(readSessionConfig({ AI_DIGEST_ROOT: "/srv/x", PORTAL_PUBLIC_URL: "http://example.test" })).toEqual({
      ok: false,
      problems: ["PORTAL_PUBLIC_URL"],
    });
  });

  it("uses the __Host- prefix only over https", () => {
    expect(sessionCookieName(true)).toBe("__Host-ai_digest_session");
    expect(sessionCookieName(false)).toBe("ai_digest_session");
  });
});

describe("demoEnabled", () => {
  it("is on only for PORTAL_DEMO exactly \"1\"", () => {
    expect(demoEnabled({ PORTAL_DEMO: "1" })).toBe(true);
    for (const v of [undefined, "", "0", "true", "yes", " 1", "1 ", "on"]) expect(demoEnabled({ PORTAL_DEMO: v })).toBe(false);
  });
});
