import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SMTPServer } from "smtp-server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import { openPortalDb, portalDbPath } from "../db/portal-auth";
import { closeSettingsDbs, setRecipientsRow } from "../db/settings";
import { createTransport } from "../mail/smtp";
import { resetPortalLog } from "./log";
import { closePortalHandle, confirmLoginLink, endSession, hasSession, requestLoginLink, safeNextPath, type LoginDeps } from "./login";

const SMTP_PASS = "p4ss-w0rd-Secret";
const SMTP_USER = "robot-user";
const FROM = "digest@example.test";
const OWNER = "owner@example.test";
const PUBLIC = "https://portal.example.test";
const T0 = new Date("2026-11-13T10:00:00Z");

interface Sink {
  port: number;
  raws: string[];
  rejectRcpt: number;
  close: () => Promise<void>;
}
const sinks: Sink[] = [];

async function sink(): Promise<Sink> {
  const raws: string[] = [];
  const s: Sink = { port: 0, raws, rejectRcpt: 0, close: async () => undefined };
  const server = new SMTPServer({
    logger: false,
    authOptional: false,
    onAuth(auth, _session, cb) {
      cb(null, { user: auth.username });
    },
    onRcptTo(address, _session, cb) {
      if (s.rejectRcpt-- > 0) {
        cb(Object.assign(new Error(`550 no such user ${address.address}`), { responseCode: 550 }));
        return;
      }
      cb();
    },
    onData(stream, session, cb) {
      const chunks: Buffer[] = [];
      stream.on("data", (c: Buffer) => chunks.push(c));
      stream.on("end", () => {
        raws.push(`X-Rcpt: ${session.envelope.rcptTo.map((r) => r.address).join(",")}\r\n${Buffer.concat(chunks).toString("utf8")}`);
        cb();
      });
    },
  });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const addr = server.server.address();
  s.port = typeof addr === "object" && addr ? addr.port : 0;
  s.close = () => new Promise((ok) => server.close(() => ok()));
  sinks.push(s);
  return s;
}

const decodeQp = (t: string) =>
  t.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
const linkOf = (raw: string): string => {
  const m = /https:\/\/portal\.example\.test\/login\/verify\?token=[A-Za-z0-9_-]+(?:&(?:amp;)?next=[A-Za-z0-9%._~-]+)?/.exec(decodeQp(raw));
  if (!m) throw new Error("no link in the mail");
  return m[0].replace("&amp;", "&").replace(/\.$/, "");
};
const tokenOf = (link: string) => new URL(link).searchParams.get("token")!;

let root: string;
let clock: Date;
let out: string[];
let err: string[];

const envFor = (port: number, extra: Record<string, string | undefined> = {}) => ({
  AI_DIGEST_ROOT: root,
  SMTP_HOST: "127.0.0.1",
  SMTP_PORT: String(port),
  SMTP_USER,
  SMTP_PASS,
  MAIL_FROM: FROM,
  PORTAL_LOGIN_EMAIL: OWNER,
  PORTAL_PUBLIC_URL: PUBLIC,
  ...extra,
});
const deps = (): LoginDeps => ({
  now: () => clock,
  createTransport: (c) => createTransport(c, { tls: { rejectUnauthorized: false } }),
});

beforeEach(() => {
  closePortalHandle();
  resetPortalLog();
  root = mkdtempSync(join(tmpdir(), "portal-login-"));
  clock = T0;
  out = [];
  err = [];
  const grab = (sink: string[]) => (chunk: unknown) => {
    sink.push(String(chunk));
    return true;
  };
  vi.spyOn(console, "log").mockImplementation((...a: unknown[]) => void out.push(a.join(" ")));
  vi.spyOn(console, "error").mockImplementation((...a: unknown[]) => void err.push(a.join(" ")));
  vi.spyOn(process.stdout, "write").mockImplementation(grab(out) as never);
  vi.spyOn(process.stderr, "write").mockImplementation(grab(err) as never);
});
afterEach(async () => {
  vi.restoreAllMocks();
  closePortalHandle();
  for (const s of sinks.splice(0)) await s.close();
  rmSync(root, { recursive: true, force: true });
});

describe("safeNextPath", () => {
  it.each([
    ["/x?y", "/x?y"],
    ["/", "/"],
    ["/a/b?c=d&e=f", "/a/b?c=d&e=f"],
    ["//evil", "/"],
    ["/\\evil", "/"],
    ["https://evil.test", "/"],
    ["javascript:alert(1)", "/"],
    ["", "/"],
    [null, "/"],
    [undefined, "/"],
    ["/a\r\nSet-Cookie: x", "/"],
    ["x/y", "/"],
    // Dot segments normalise to `//evil` (protocol-relative) in the router: an open redirect after login (impl-review F1).
    ["/.//evil.test", "/"],
    ["/..//evil.test", "/"],
    ["/a/..//evil.test", "/"],
    ["/%2e//evil.test", "/"],
    ["/%2e%2e//evil.test", "/"],
    ["/a/./b/../c?d", "/a/c?d"],
  ])("%j -> %j", (raw, expected) => {
    expect(safeNextPath(raw as string | null | undefined)).toBe(expected);
  });
});

describe("requestLoginLink", () => {
  it("mails a link built from PORTAL_PUBLIC_URL to PORTAL_LOGIN_EMAIL only", async () => {
    const s = await sink();
    expect(await requestLoginLink(envFor(s.port), {}, deps())).toBe("sent");
    expect(s.raws).toHaveLength(1);
    const raw = s.raws[0]!;
    expect(raw).toContain(`X-Rcpt: ${OWNER}\r\n`);
    expect(raw).toContain(`From: ${FROM}`);
    expect(raw).toMatch(/Subject: =\?UTF-8\?[BQ]\?/i);
    const link = linkOf(raw);
    expect(link.startsWith(`${PUBLIC}/login/verify?token=`)).toBe(true);
    expect(link).not.toContain("127.0.0.1");
    expect(link).not.toContain("next=");
  });

  it("a stored digest recipient list never receives the login link (S-09)", async () => {
    const s = await sink();
    setRecipientsRow({ AI_DIGEST_ROOT: root }, "digest-reader@list.invalid", T0);
    closeSettingsDbs();
    expect(await requestLoginLink(envFor(s.port), {}, deps())).toBe("sent");
    expect(s.raws[0]).toContain(`X-Rcpt: ${OWNER}\r\n`);
    expect(s.raws[0]).not.toContain("digest-reader@list.invalid");
  });

  it("carries a validated next into the link and drops an open redirect", async () => {
    const s = await sink();
    await requestLoginLink(envFor(s.port), { next: "/x?y" }, deps());
    const link = linkOf(s.raws[0]!);
    expect(new URL(link).searchParams.get("next")).toBe("/x?y");
    expect(link).toContain("next=%2Fx%3Fy");
    await requestLoginLink(envFor(s.port), { next: "//evil.test" }, deps());
    const second = linkOf(s.raws[1]!);
    expect(second).not.toContain("next=");
    expect(second).not.toContain("evil");
  });

  it("throttles the 4th request in 15 minutes without sending a mail", async () => {
    const s = await sink();
    const env = envFor(s.port);
    for (let i = 0; i < 3; i++) expect(await requestLoginLink(env, {}, deps())).toBe("sent");
    expect(await requestLoginLink(env, {}, deps())).toBe("throttled");
    expect(s.raws).toHaveLength(3);
    expect(out.join("")).toContain("portal: login_link result=throttled");
  });

  it("a refused send is failed and still counts toward the throttle", async () => {
    const s = await sink();
    const env = envFor(s.port);
    s.rejectRcpt = 1;
    expect(await requestLoginLink(env, {}, deps())).toBe("failed");
    expect(await requestLoginLink(env, {}, deps())).toBe("sent");
    expect(await requestLoginLink(env, {}, deps())).toBe("sent");
    expect(await requestLoginLink(env, {}, deps())).toBe("throttled");
    expect(s.raws).toHaveLength(2);
  });

  it("missing configuration is not_configured, sends nothing and writes no database", async () => {
    const s = await sink();
    for (const missing of ["SMTP_HOST", "SMTP_PASS", "PORTAL_LOGIN_EMAIL", "PORTAL_PUBLIC_URL"]) {
      expect(await requestLoginLink(envFor(s.port, { [missing]: undefined }), {}, deps())).toBe("not_configured");
    }
    expect(await requestLoginLink({ ...envFor(s.port), AI_DIGEST_ROOT: " " }, {}, deps())).toBe("not_configured");
    expect(s.raws).toHaveLength(0);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("a root whose data/portal is a file fails closed without throwing", async () => {
    const s = await sink();
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "portal"), "not a directory");
    expect(await requestLoginLink(envFor(s.port), {}, deps())).toBe("failed");
    expect(hasSession(envFor(s.port), "whatever", deps())).toBe(false);
    expect(confirmLoginLink(envFor(s.port), "whatever", deps())).toEqual({ ok: false, reason: "busy" });
    expect(s.raws).toHaveLength(0);
    expect(err.join("")).toContain("portal: db=unavailable");
  });

  it("a locked database is busy, never thrown", async () => {
    const s = await sink();
    const env = envFor(s.port);
    openPortalDb(env).close();
    const holder = openPortalDb(env);
    holder.exec("BEGIN IMMEDIATE");
    try {
      expect(await requestLoginLink(env, {}, deps())).toBe("busy");
    } finally {
      holder.exec("ROLLBACK");
      holder.close();
    }
    expect(s.raws).toHaveLength(0);
  }, 20_000);
});

describe("confirmLoginLink, hasSession, endSession", () => {
  it("a link yields a session once, then invalid; the session ends on logout", async () => {
    const s = await sink();
    const env = envFor(s.port);
    await requestLoginLink(env, {}, deps());
    const token = tokenOf(linkOf(s.raws[0]!));
    const r = confirmLoginLink(env, token, deps());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.maxAgeSeconds).toBe(30 * 24 * 3600);
    expect(hasSession(env, r.sessionToken, deps())).toBe(true);
    expect(confirmLoginLink(env, token, deps())).toEqual({ ok: false, reason: "invalid" });
    expect(hasSession(env, "nope", deps())).toBe(false);
    endSession(env, r.sessionToken, deps());
    expect(hasSession(env, r.sessionToken, deps())).toBe(false);
  });

  it("an expired link is invalid", async () => {
    const s = await sink();
    const env = envFor(s.port);
    await requestLoginLink(env, {}, deps());
    clock = new Date(T0.getTime() + 16 * 60_000);
    expect(confirmLoginLink(env, tokenOf(linkOf(s.raws[0]!)), deps())).toEqual({ ok: false, reason: "invalid" });
  });

  it("a session needs no SMTP variable, only the root and PORTAL_PUBLIC_URL", async () => {
    const s = await sink();
    const env = envFor(s.port);
    await requestLoginLink(env, {}, deps());
    const r = confirmLoginLink(env, tokenOf(linkOf(s.raws[0]!)), deps());
    if (!r.ok) throw new Error("no session");
    const sessionOnly = { AI_DIGEST_ROOT: root, PORTAL_PUBLIC_URL: PUBLIC };
    expect(hasSession(sessionOnly, r.sessionToken, deps())).toBe(true);
    expect(hasSession({ AI_DIGEST_ROOT: root }, r.sessionToken, deps())).toBe(false);
    expect(hasSession({ PORTAL_PUBLIC_URL: PUBLIC }, r.sessionToken, deps())).toBe(false);
    endSession(sessionOnly, r.sessionToken, deps());
    expect(hasSession(sessionOnly, r.sessionToken, deps())).toBe(false);
  });

  it("confirm with missing configuration is not_configured", () => {
    expect(confirmLoginLink({}, "t", deps())).toEqual({ ok: false, reason: "not_configured" });
  });
});

describe("risk #7: no secret in any output line", () => {
  it("never prints a token, link, session token, address or config value, failure path included", async () => {
    const s = await sink();
    const env = envFor(s.port);
    s.rejectRcpt = 1;
    await requestLoginLink(env, { next: "/x?y" }, deps()); // refused: the server echoes the recipient
    await requestLoginLink(env, { next: "/x?y" }, deps());
    const link = linkOf(s.raws[0]!);
    const token = tokenOf(link);
    const r = confirmLoginLink(env, token, deps());
    confirmLoginLink(env, token, deps());
    if (!r.ok) throw new Error("no session");
    hasSession(env, r.sessionToken, deps());
    endSession(env, r.sessionToken, deps());
    for (let i = 0; i < 3; i++) await requestLoginLink(env, {}, deps()); // reaches the throttle
    await requestLoginLink({ ...env, SMTP_HOST: undefined }, {}, deps());

    const all = [...out, ...err].join("\n");
    expect(all).toContain("portal: login_link result=sent");
    expect(all).toContain("portal: login_link result=failed");
    expect(all).toContain("portal: login_confirm result=ok");
    expect(all).toContain("portal: login_confirm result=invalid");
    for (const secret of [token, link, r.sessionToken, SMTP_PASS, SMTP_USER, FROM, OWNER, PUBLIC, "portal.example.test", "127.0.0.1"]) {
      expect(all.toLowerCase()).not.toContain(secret.toLowerCase());
    }
  });
});

/** Drops a table behind the portal db's back, so the next statement fails with a coded SQLite error. */
function sabotage(env: Record<string, string | undefined>, table: string): void {
  openPortalDb(env).close();
  const raw = new Database(portalDbPath(env)!);
  raw.exec(`DROP TABLE ${table}`);
  raw.close();
}

describe("login-path lines (OB-39)", () => {
  it("a db error in a link request logs <name> <code>, result failed", async () => {
    const s = await sink();
    const env = envFor(s.port);
    sabotage(env, "login_requests");
    expect(await requestLoginLink(env, {}, deps())).toBe("failed");
    expect(err.join("\n")).toContain("portal: login_link db error | SqliteError SQLITE_ERROR");
  });

  it("a send failure logs code, reply and command before the redacted text", async () => {
    const s = await sink();
    s.rejectRcpt = 1;
    expect(await requestLoginLink(envFor(s.port), {}, deps())).toBe("failed");
    expect(err.join("\n")).toMatch(/portal: login_link send failed code=EENVELOPE response=550 command=RCPT \| /);
  });

  it("not_configured also names the missing variables", async () => {
    expect(await requestLoginLink({ AI_DIGEST_ROOT: root, PORTAL_PUBLIC_URL: PUBLIC }, {}, deps())).toBe("not_configured");
    expect(err.join("\n")).toContain("portal: config missing or invalid: MAIL_FROM,PORTAL_LOGIN_EMAIL,SMTP_HOST,SMTP_PASS,SMTP_PORT,SMTP_USER");
  });

  it("confirm, session check and logout each log their db error; confirm says unavailable, UI value stays busy", async () => {
    const s = await sink();
    const env = envFor(s.port);
    sabotage(env, "sessions");
    sabotage(env, "login_tokens");
    expect(confirmLoginLink(env, "tok", deps())).toEqual({ ok: false, reason: "busy" });
    expect(hasSession(env, "tok", deps())).toBe(false);
    endSession(env, "tok", deps());
    const all = [...out, ...err].join("\n");
    expect(all).toContain("portal: login_confirm db error | SqliteError SQLITE_ERROR");
    expect(all).toContain("portal: login_confirm result=unavailable");
    expect(all).toContain("portal: session_check db error | SqliteError SQLITE_ERROR");
    expect(all).toContain("portal: logout db error | SqliteError SQLITE_ERROR");
  });

  it("a repeated db error is written once inside 60 s and again after", async () => {
    const s = await sink();
    const env = envFor(s.port);
    sabotage(env, "sessions");
    const count = () => err.filter((l) => l.includes("session_check db error")).length;
    hasSession(env, "tok", deps());
    hasSession(env, "tok", deps());
    expect(count()).toBe(1);
    clock = new Date(T0.getTime() + 61_000);
    hasSession(env, "tok", deps());
    expect(count()).toBe(2);
  });

  it("a bad session config is named once by hasSession", () => {
    hasSession({ AI_DIGEST_ROOT: root }, "tok", deps());
    hasSession({ AI_DIGEST_ROOT: root }, "tok", deps());
    expect(err.filter((l) => l.includes("config missing or invalid: PORTAL_PUBLIC_URL"))).toHaveLength(1);
  });

  it("never prints a planted value, including an SMTP failure that echoes the password", async () => {
    const s = await sink();
    const env = envFor(s.port, { PORTAL_PUBLIC_URL: "https://portal.example.test/leak-path?q=zz-planted-zz" });
    await requestLoginLink(env, {}, deps());
    const good = envFor(s.port);
    await requestLoginLink(good, {}, {
      ...deps(),
      createTransport: () => {
        throw new Error(`auth failed for ${SMTP_USER} with ${SMTP_PASS} at 127.0.0.1 ${OWNER}`);
      },
    });
    const all = [...out, ...err].join("\n").toLowerCase();
    for (const p of [SMTP_PASS, SMTP_USER, OWNER, "zz-planted-zz", "leak-path", "127.0.0.1", root]) {
      expect(all).not.toContain(p.toLowerCase());
    }
  });
});

describe("one portal.db handle per process (follow-up 6)", () => {
  it("two session checks open and migrate portal.db once", async () => {
    const s = await sink();
    const env = envFor(s.port);
    let opens = 0;
    const counting: LoginDeps = {
      ...deps(),
      openPortalDb: (e) => {
        opens++;
        return openPortalDb(e);
      },
    };
    hasSession(env, "a", counting);
    hasSession(env, "b", counting);
    endSession(env, "c", counting);
    expect(opens).toBe(1);
  });

  it("a failed open is not cached: the next call opens again", () => {
    const env = envFor(1);
    let opens = 0;
    const flaky: LoginDeps = {
      ...deps(),
      openPortalDb: (e) => {
        opens++;
        if (opens === 1) throw Object.assign(new Error("x"), { code: "SQLITE_CANTOPEN" });
        return openPortalDb(e);
      },
    };
    expect(hasSession(env, "a", flaky)).toBe(false);
    expect(hasSession(env, "a", flaky)).toBe(false);
    expect(opens).toBe(2);
  });
});
