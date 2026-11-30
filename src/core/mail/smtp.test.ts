import { describe, expect, it } from "vitest";
import { isCertainlyUndelivered, smtpStage, readMailConfig, readTransportConfig, redactor, type MailConfig } from "./smtp";

const VALID = {
  SMTP_HOST: "smtp.example.test",
  SMTP_PORT: "587",
  SMTP_USER: "robot-user",
  SMTP_PASS: "p4ss-w0rd-Secret",
  MAIL_FROM: "digest@example.test",
  MAIL_TO: "reader@example.test",
};
const NAMES = Object.keys(VALID);

describe("readMailConfig", () => {
  it("returns the config when all six variables are valid", () => {
    const r = readMailConfig(VALID);
    expect(r).toEqual({
      ok: true,
      config: {
        host: "smtp.example.test",
        port: 587,
        user: "robot-user",
        pass: "p4ss-w0rd-Secret",
        from: "digest@example.test",
        to: "reader@example.test",
        secure: false,
        requireTLS: true,
      },
    });
  });

  it.each(NAMES)("names %s when it is missing or blank", (name) => {
    const missing: Record<string, string | undefined> = { ...VALID };
    delete missing[name];
    expect(readMailConfig(missing)).toEqual({ ok: false, problems: [name] });
    expect(readMailConfig({ ...VALID, [name]: "   " })).toEqual({ ok: false, problems: [name] });
  });

  it("lists every missing variable by name only", () => {
    const r = readMailConfig({});
    expect(r).toEqual({ ok: false, problems: NAMES });
  });

  it.each(["abc", "0", "70000", "58.7", "-1"])("names SMTP_PORT for %s", (port) => {
    expect(readMailConfig({ ...VALID, SMTP_PORT: port })).toEqual({ ok: false, problems: ["SMTP_PORT"] });
  });

  it.each(["a@b.c,d@e.f", "a@b.c;d@e.f", "a @b.c", "a@b@c", "nobody", "a@b.c\n"])("names MAIL_TO for %j", (to) => {
    expect(readMailConfig({ ...VALID, MAIL_TO: to })).toEqual({ ok: false, problems: ["MAIL_TO"] });
  });

  it("never puts a value in the problem list", () => {
    const r = readMailConfig({ ...VALID, SMTP_PORT: "p4ss-w0rd-Secret", MAIL_TO: "a@b@c" });
    expect(JSON.stringify(r)).not.toContain("p4ss-w0rd-Secret");
    expect(JSON.stringify(r)).not.toContain("a@b@c");
  });

  it("port 465 is implicit TLS, any other port requires STARTTLS", () => {
    const c465 = readMailConfig({ ...VALID, SMTP_PORT: "465" });
    const c587 = readMailConfig({ ...VALID, SMTP_PORT: "587" });
    const c25 = readMailConfig({ ...VALID, SMTP_PORT: "25" });
    expect(c465.ok && [c465.config.secure, c465.config.requireTLS]).toEqual([true, false]);
    expect(c587.ok && [c587.config.secure, c587.config.requireTLS]).toEqual([false, true]);
    expect(c25.ok && [c25.config.secure, c25.config.requireTLS]).toEqual([false, true]);
  });
});

describe("isCertainlyUndelivered", () => {
  const e = (props: object) => Object.assign(new Error("x"), props);
  it.each([
    [{ code: "EENVELOPE", command: "RCPT TO", responseCode: 550 }],
    [{ code: "EAUTH", responseCode: 535 }],
    [{ code: "EMESSAGE", command: "DATA", responseCode: 554 }],
    [{ code: "ECONNECTION", command: "CONN", responseCode: 421 }],
    [{ responseCode: 400 }],
    [{ responseCode: 599 }],
    [{ code: "ECONFIG" }],
    [{ code: "EDNS" }],
    [{ code: "ETLS" }],
    [{ code: "EAUTH" }],
    [{ code: "ENOAUTH" }],
    [{ code: "EENVELOPE" }],
  ])("true for %j", (props) => {
    expect(isCertainlyUndelivered(e(props))).toBe(true);
  });

  it.each([
    [{ code: "ECONNECTION", command: "CONN" }],
    [{ code: "ESOCKET", command: "CONN" }],
    [{ code: "ETIMEDOUT", command: "CONN" }],
    [{ code: "ETIMEDOUT" }],
    [{ command: "DATA" }],
    [{ code: "EMESSAGE" }],
    [{ code: "ESTREAM" }],
    [{ code: "EPROTOCOL" }],
    [{ responseCode: 250 }],
    [{ responseCode: 600 }],
    [{}],
  ])("false for %j", (props) => {
    expect(isCertainlyUndelivered(e(props))).toBe(false);
  });

  it("false for a string, undefined and null", () => {
    expect(isCertainlyUndelivered("boom")).toBe(false);
    expect(isCertainlyUndelivered(undefined)).toBe(false);
    expect(isCertainlyUndelivered(null)).toBe(false);
  });
});

describe("redactor", () => {
  const config = (over: Partial<MailConfig> = {}): MailConfig => ({
    host: "smtp.example.test",
    port: 587,
    user: "robot-user",
    pass: "p4ss-w0rd-Secret",
    from: "digest@example.test",
    to: "reader@example.test",
    secure: false,
    requireTLS: true,
    ...over,
  });

  it("removes user, password, host and both addresses", () => {
    const out = redactor(config())(
      "535 robot-user p4ss-w0rd-Secret at smtp.example.test from digest@example.test to reader@example.test",
    );
    for (const v of ["robot-user", "p4ss-w0rd-Secret", "smtp.example.test", "digest@example.test", "reader@example.test"]) {
      expect(out).not.toContain(v);
    }
    expect(out).toContain("***");
  });

  it("removes a value that is a substring of another fully, longest first", () => {
    const out = redactor(config({ user: "reader", to: "reader@example.test", from: "x@y.z" }))("to reader@example.test user reader");
    expect(out).toBe("to *** user ***");
  });

  it("masks every address of a recipient list, not just the first", () => {
    const out = redactor({ ...config(), to: ["a1@list.invalid", "b2@list.invalid"] })("rcpt a1@list.invalid and B2@LIST.invalid");
    expect(out).toBe("rcpt *** and ***");
  });

  it("removes an upper-cased echo", () => {
    const out = redactor(config())("login ROBOT-USER failed for READER@EXAMPLE.TEST");
    expect(out).not.toMatch(/robot-user/i);
    expect(out).not.toMatch(/reader@example/i);
  });

  it("treats regex metacharacters literally", () => {
    const r = redactor(config({ pass: "a+b.c" }));
    expect(r("pw a+b.c here, aab-c stays")).toBe("pw *** here, aab-c stays");
  });

  it("ignores empty values", () => {
    expect(redactor(config({ user: "" }))("plain text")).toBe("plain text");
  });
});

describe("readTransportConfig", () => {
  const TRANSPORT: Record<string, string> = { ...VALID };
  delete TRANSPORT.MAIL_TO;
  it("needs only the five transport names and returns no recipient", () => {
    const r = readTransportConfig(TRANSPORT);
    expect(r).toEqual({
      ok: true,
      config: {
        host: "smtp.example.test",
        port: 587,
        user: "robot-user",
        pass: "p4ss-w0rd-Secret",
        from: "digest@example.test",
        secure: false,
        requireTLS: true,
      },
    });
  });

  it("names every missing variable and never MAIL_TO", () => {
    expect(readTransportConfig({})).toEqual({
      ok: false,
      problems: ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "MAIL_FROM"],
    });
  });

  it("port 465 is implicit TLS and a bad port is named", () => {
    const c = readTransportConfig({ ...TRANSPORT, SMTP_PORT: "465" });
    expect(c.ok && [c.config.secure, c.config.requireTLS]).toEqual([true, false]);
    expect(readTransportConfig({ ...TRANSPORT, SMTP_PORT: "x" })).toEqual({ ok: false, problems: ["SMTP_PORT"] });
  });
});

describe("smtpStage", () => {
  const e = (code: string | undefined, command?: string) => Object.assign(new Error("x"), { code, command });
  it("names the SMTP stage of a transport error", () => {
    expect(smtpStage(e("EENVELOPE", "MAIL FROM"))).toBe("mail");
    expect(smtpStage(e("EENVELOPE", "RCPT TO"))).toBe("rcpt");
    expect(smtpStage(e("EMESSAGE", "DATA"))).toBe("data");
    expect(smtpStage(e("EAUTH", "AUTH PLAIN"))).toBe("auth");
    expect(smtpStage(e("ECONNECTION"))).toBe("conn");
    expect(smtpStage(e("ETIMEDOUT"))).toBe("conn");
    expect(smtpStage(new Error("odd"))).toBe("other");
    expect(smtpStage("not an error")).toBe("other");
  });
});
