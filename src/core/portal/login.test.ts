import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SMTPServer } from "smtp-server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import {
  closeGuestsDbs,
  consumeGuestToken,
  hasGuestsHandle,
  GUEST_SESSION_DAYS,
  guestsDbPath,
  insertGuest,
  listGuests,
  openGuestsWriter,
  setDisabled,
} from "../db/guests";
import { DEMO_SESSION_DAYS, closeDemoDbs, demoDbPath, openDemoWriter, requestLink as requestDemoLink } from "../db/demo";
import { clearReadOnlyHandles } from "../db/read-only";
import { openPortalDb, portalDbPath } from "../db/portal-auth";
import { closeSettingsDbs, setRecipientsRow } from "../db/settings";
import { createTransport } from "../mail/smtp";
import { resetPortalLog } from "./log";
import {
  closePortalHandle,
  confirmLoginLink,
  endDemoSession,
  endGuestSession,
  endSession,
  hasSession,
  requestLinkForAddress,
  requestLoginLink,
  safeNextPath,
  sessionRole,
  type LoginDeps,
} from "./login";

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
  closeGuestsDbs();
  closeDemoDbs();
  clearReadOnlyHandles();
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

// ---- guest login (guest-access phase 3) ----

const GUEST = "zzguest-a@reader.invalid";
/** Deps whose owner-store opener counts its calls: a kept portal handle opens once. */
function countingDeps(): { deps: LoginDeps; opens: () => number } {
  let n = 0;
  return { deps: { ...deps(), openPortalDb: (e) => (n++, openPortalDb(e)) }, opens: () => n };
}
const lineWords = (lines: string[], prefix: string) => lines.filter((l) => l.startsWith(prefix));
const allLines = () => [...out, ...err];

/** A guest row with its invitation token; `activate` also confirms it so the row is `active`. */
function seedGuest(env: Record<string, string | undefined>, address = GUEST, at = T0): { id: number; token: string } {
  const r = insertGuest(openGuestsWriter(env), address, at);
  if (r.kind !== "ok") throw new Error("seed");
  return { id: r.id, token: r.token };
}
function activeGuest(env: Record<string, string | undefined>, address = GUEST): number {
  const g = seedGuest(env, address);
  if (consumeGuestToken(openGuestsWriter(env), g.token, T0) === null) throw new Error("activate");
  return g.id;
}
const count = (path: string | null, table: string): number => {
  if (path === null || !existsSync(path)) return 0;
  const raw = new Database(path, { readonly: true });
  try {
    return (raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  } finally {
    raw.close();
  }
};
const ownerBucket = (env: Record<string, string | undefined>) => count(portalDbPath(env), "login_requests");
const guestBucket = (env: Record<string, string | undefined>) => count(guestsDbPath(env), "guest_link_requests");

describe("requestLinkForAddress", () => {
  it("the owner address (any case, padded) takes the owner path: owner mail, owner bucket, role=owner", async () => {
    const s = await sink();
    const env = envFor(s.port);
    const r = await requestLinkForAddress(env, { address: `  ${OWNER.toUpperCase()} ` }, deps());
    expect(r).toEqual({ result: "sent", role: "owner" });
    expect(s.raws).toHaveLength(1);
    expect(s.raws[0]).toContain(`X-Rcpt: ${OWNER}\r\n`);
    expect(ownerBucket(env)).toBe(1);
    expect(existsSync(guestsDbPath(env)!)).toBe(false);
    expect(lineWords(out, "portal: login_link")).toEqual(["portal: login_link result=sent role=owner"]);
  });

  it("an active guest gets one mail to that address and counts in the guest bucket only", async () => {
    const s = await sink();
    const env = envFor(s.port);
    activeGuest(env);
    const r = await requestLinkForAddress(env, { address: ` ${GUEST.toUpperCase()}` , next: "/items" }, deps());
    expect(r).toEqual({ result: "sent", role: "guest" });
    expect(s.raws).toHaveLength(1);
    expect(s.raws[0]).toContain(`X-Rcpt: ${GUEST}\r\n`);
    expect(s.raws[0]).not.toContain(OWNER);
    expect(guestBucket(env)).toBe(1);
    expect(ownerBucket(env)).toBe(0);
    expect(lineWords(out, "portal: login_link")).toEqual(["portal: login_link result=sent role=guest"]);
    const link = linkOf(s.raws[0]!);
    expect(new URL(link).searchParams.get("next")).toBe("/items");
    expect(confirmLoginLink(env, tokenOf(link), deps())).toMatchObject({ ok: true, role: "guest" });
  });

  it("an invited guest inside the invitation window gets a link", async () => {
    const s = await sink();
    const env = envFor(s.port);
    seedGuest(env);
    expect(await requestLinkForAddress(env, { address: GUEST }, deps())).toEqual({ result: "sent", role: "guest" });
    expect(s.raws).toHaveLength(1);
  });

  it("unknown, disabled, expired and malformed addresses store and send nothing and log ignored", async () => {
    const s = await sink();
    const env = envFor(s.port);
    seedGuest(env, "zzexpired@reader.invalid");
    const off = activeGuest(env, "zzoff@reader.invalid");
    setDisabled(openGuestsWriter(env), off, T0);
    const tokensBefore = count(guestsDbPath(env), "guest_tokens");
    const tries = ["zznobody@reader.invalid", "zzoff@reader.invalid", "zzexpired@reader.invalid", "not an address", "a@b.invalid, c@d.invalid", "", "   ", `${"x".repeat(300)}@reader.invalid`];
    clock = new Date(T0.getTime() + 8 * 86_400_000);
    for (const address of tries) {
      expect(await requestLinkForAddress(env, { address }, deps()), address).toEqual({ result: "ignored", role: "none" });
    }
    expect(s.raws).toHaveLength(0);
    expect(count(guestsDbPath(env), "guest_tokens")).toBe(tokensBefore);
    expect(guestBucket(env)).toBe(0);
    expect(ownerBucket(env)).toBe(0);
    expect(lineWords(out, "portal: login_link")).toEqual(tries.map(() => "portal: login_link result=ignored role=none"));
  });

  it("without guests.db an unknown address is ignored and the file is not created", async () => {
    const s = await sink();
    const env = envFor(s.port);
    expect(await requestLinkForAddress(env, { address: GUEST }, deps())).toEqual({ result: "ignored", role: "none" });
    expect(existsSync(guestsDbPath(env)!)).toBe(false);
  });

  it("the 4th request of one guest in 15 minutes is throttled without a mail", async () => {
    const s = await sink();
    const env = envFor(s.port);
    activeGuest(env);
    for (let i = 0; i < 3; i++) expect((await requestLinkForAddress(env, { address: GUEST }, deps())).result).toBe("sent");
    expect(await requestLinkForAddress(env, { address: GUEST }, deps())).toEqual({ result: "throttled", role: "guest" });
    expect(s.raws).toHaveLength(3);
    expect(out.join("")).toContain("portal: login_link result=throttled role=guest");
    expect(ownerBucket(env)).toBe(0);
  });

  it("missing configuration is not_configured and sends nothing", async () => {
    const s = await sink();
    expect((await requestLinkForAddress(envFor(s.port, { SMTP_HOST: undefined }), { address: GUEST }, deps())).result).toBe("not_configured");
    expect(s.raws).toHaveLength(0);
  });

  it("a guest SMTP refusal that echoes the address logs a send failure with no address and no tail", async () => {
    const s = await sink();
    const env = envFor(s.port);
    activeGuest(env, "Zz-Echo-Guest@Reader.Invalid".toLowerCase());
    s.rejectRcpt = 1;
    expect(await requestLinkForAddress(env, { address: "ZZ-ECHO-GUEST@reader.invalid" }, deps())).toEqual({ result: "failed", role: "guest" });
    const send = lineWords(err, "portal: login_link send failed");
    expect(send).toEqual(["portal: login_link send failed code=EENVELOPE response=550 command=RCPT"]);
    expect(out.join("\n")).toContain("portal: login_link result=failed role=guest");
    expect(allLines().join("\n")).not.toContain("@");
    expect(allLines().join("\n").toLowerCase()).not.toContain("echo-guest");
  });

  it("a guest store fault logs the existing db error word and answers failed", async () => {
    const s = await sink();
    const env = envFor(s.port);
    activeGuest(env);
    closeGuestsDbs();
    const raw = new Database(guestsDbPath(env)!);
    raw.exec("DROP TABLE guest_link_requests");
    raw.close();
    const probe = countingDeps();
    expect(hasSession(env, "nope", probe.deps)).toBe(false);
    openGuestsWriter(env);
    expect((await requestLinkForAddress(env, { address: GUEST }, probe.deps)).result).toBe("failed");
    expect(err.join("\n")).toContain("portal: guests_db=error op=link | SqliteError SQLITE_ERROR");
    expect(err.join("\n")).not.toContain("portal: login_link db error");
    expect(s.raws).toHaveLength(0);
    expect(allLines().join("\n")).not.toContain("@");
    expect(hasGuestsHandle(env)).toBe(false);
    hasSession(env, "nope", probe.deps);
    expect(probe.opens()).toBe(1);
  });

  it("no captured line of any address path contains an address, a token or the link", async () => {
    const s = await sink();
    const env = envFor(s.port);
    activeGuest(env);
    await requestLinkForAddress(env, { address: GUEST }, deps());
    await requestLinkForAddress(env, { address: OWNER }, deps());
    await requestLinkForAddress(env, { address: "zznobody@reader.invalid" }, deps());
    const token = tokenOf(linkOf(s.raws[0]!));
    const all = allLines().join("\n");
    expect(all).not.toContain("@");
    expect(all).not.toContain(token);
    expect(all).not.toContain("portal.example.test");
  });
});

describe("confirmLoginLink by store and role", () => {
  it("an owner token gives role owner and today's exact line", async () => {
    const s = await sink();
    const env = envFor(s.port);
    await requestLoginLink(env, {}, deps());
    const r = confirmLoginLink(env, tokenOf(linkOf(s.raws[0]!)), deps());
    expect(r).toMatchObject({ ok: true, role: "owner", maxAgeSeconds: 30 * 24 * 3600 });
    expect(lineWords(out, "portal: login_confirm")).toEqual(["portal: login_confirm result=ok"]);
  });

  it("a guest invitation token gives role guest, activates the guest and logs role=guest", async () => {
    const env = envFor(1);
    const g = seedGuest(env);
    const r = confirmLoginLink(env, g.token, deps());
    expect(r).toMatchObject({ ok: true, role: "guest", maxAgeSeconds: GUEST_SESSION_DAYS * 24 * 3600 });
    expect(listGuests(openGuestsWriter(env), T0)[0]).toMatchObject({ status: "active" });
    expect(lineWords(out, "portal: login_confirm")).toEqual(["portal: login_confirm result=ok role=guest"]);
    expect(confirmLoginLink(env, g.token, deps())).toEqual({ ok: false, reason: "invalid" });
    expect(lineWords(out, "portal: login_confirm").at(-1)).toBe("portal: login_confirm result=invalid");
  });

  it("a token neither store knows is invalid with today's line, with and without guests.db", async () => {
    const env = envFor(1);
    expect(confirmLoginLink(env, "nope", deps())).toEqual({ ok: false, reason: "invalid" });
    expect(existsSync(guestsDbPath(env)!)).toBe(false);
    activeGuest(env);
    expect(confirmLoginLink(env, "nope", deps())).toEqual({ ok: false, reason: "invalid" });
    expect(lineWords(out, "portal: login_confirm")).toEqual(["portal: login_confirm result=invalid", "portal: login_confirm result=invalid"]);
  });

  it("a guest-store fault in confirm is guests_db=error op=confirm; the owner handle stays, the guests handle goes", () => {
    const env = envFor(1);
    seedGuest(env);
    const probe = countingDeps();
    expect(hasSession(env, "nope", probe.deps)).toBe(false);
    closeGuestsDbs();
    const raw = new Database(guestsDbPath(env)!);
    raw.exec("DROP TABLE guest_tokens");
    raw.close();
    openGuestsWriter(env);
    expect(confirmLoginLink(env, "some-token", probe.deps)).toEqual({ ok: false, reason: "busy" });
    expect(err.join("\n")).toContain("portal: guests_db=error op=confirm | SqliteError SQLITE_ERROR");
    expect(err.join("\n")).not.toContain("portal: login_confirm db error");
    expect(lineWords(out, "portal: login_confirm")).toEqual(["portal: login_confirm result=unavailable"]);
    expect(hasGuestsHandle(env)).toBe(false);
    hasSession(env, "nope", probe.deps);
    expect(probe.opens()).toBe(1);
  });

  it("an owner-store fault inside confirm keeps the owner words and drops the owner handle", () => {
    const env = envFor(1);
    seedGuest(env);
    sabotage(env, "login_tokens");
    openGuestsWriter(env);
    const probe = countingDeps();
    expect(confirmLoginLink(env, "some-token", probe.deps)).toEqual({ ok: false, reason: "busy" });
    expect(err.join("\n")).toContain("portal: login_confirm db error | SqliteError SQLITE_ERROR");
    expect(err.join("\n")).not.toContain("guests_db=error");
    expect(hasGuestsHandle(env)).toBe(true);
    hasSession(env, "nope", probe.deps);
    expect(probe.opens()).toBe(2);
  });

  it("the owner store is tried first: an owner token never touches the guest store", async () => {
    const s = await sink();
    const env = envFor(s.port);
    const id = activeGuest(env);
    await requestLoginLink(env, {}, deps());
    const spy = vi.fn();
    confirmLoginLink(env, tokenOf(linkOf(s.raws[0]!)), { ...deps(), openGuestsDb: ((e: never) => (spy(), openGuestsWriter(e))) as never });
    expect(spy).not.toHaveBeenCalled();
    expect(listGuests(openGuestsWriter(env), T0).find((g) => g.id === id)?.logins).toHaveLength(1);
  });
});

describe("sessionRole and endGuestSession", () => {
  const sessions = async (env: Record<string, string | undefined>, s: Sink) => {
    await requestLoginLink(env, {}, deps());
    const owner = confirmLoginLink(env, tokenOf(linkOf(s.raws[0]!)), deps());
    const guest = confirmLoginLink(env, seedGuest(env).token, deps());
    if (!owner.ok || !guest.ok) throw new Error("sessions");
    return { owner: owner.sessionToken, guest: guest.sessionToken };
  };

  it("resolves each cookie to its own store, the owner first, and never crosses them", async () => {
    const s = await sink();
    const env = envFor(s.port);
    const t = await sessions(env, s);
    expect(sessionRole(env, { owner: t.owner }, deps())).toBe("owner");
    expect(sessionRole(env, { guest: t.guest }, deps())).toBe("guest");
    expect(sessionRole(env, { owner: t.owner, guest: t.guest }, deps())).toBe("owner");
    expect(sessionRole(env, { owner: t.guest }, deps())).toBeNull();
    expect(sessionRole(env, { guest: t.owner }, deps())).toBeNull();
    expect(sessionRole(env, { owner: "nope", guest: t.guest }, deps())).toBe("guest");
    expect(sessionRole(env, {}, deps())).toBeNull();
    expect(hasSession(env, t.guest, deps())).toBe(false);
  });

  it("a disabled or removed guest and an ended session give null", async () => {
    const s = await sink();
    const env = envFor(s.port);
    const t = await sessions(env, s);
    endGuestSession(env, t.guest, deps());
    expect(sessionRole(env, { guest: t.guest }, deps())).toBeNull();
    const g2 = confirmLoginLink(env, seedGuest(env, "zzother@reader.invalid").token, deps());
    if (!g2.ok) throw new Error("g2");
    expect(sessionRole(env, { guest: g2.sessionToken }, deps())).toBe("guest");
    setDisabled(openGuestsWriter(env), listGuests(openGuestsWriter(env), T0).find((g) => g.address === "zzother@reader.invalid")!.id, T0);
    expect(sessionRole(env, { guest: g2.sessionToken }, deps())).toBeNull();
  });

  it("an expired guest session gives null", async () => {
    const s = await sink();
    const env = envFor(s.port);
    const t = await sessions(env, s);
    clock = new Date(T0.getTime() + (GUEST_SESSION_DAYS + 1) * 86_400_000);
    expect(sessionRole(env, { guest: t.guest }, deps())).toBeNull();
  });

  it("needs only the root and PORTAL_PUBLIC_URL, and creates no guests.db", async () => {
    const env = envFor(1);
    expect(sessionRole({ AI_DIGEST_ROOT: root, PORTAL_PUBLIC_URL: PUBLIC }, { guest: "tok" }, deps())).toBeNull();
    expect(existsSync(guestsDbPath(env)!)).toBe(false);
    expect(sessionRole({ AI_DIGEST_ROOT: root }, { owner: "tok" }, deps())).toBeNull();
  });

  it("a store fault is null with the existing session_check db error word", async () => {
    const s = await sink();
    const env = envFor(s.port);
    const t = await sessions(env, s);
    closeGuestsDbs();
    const raw = new Database(guestsDbPath(env)!);
    raw.exec("DROP TABLE guest_sessions");
    raw.close();
    expect(sessionRole(env, { guest: t.guest }, deps())).toBeNull();
    expect(err.join("\n")).toContain("portal: guests_db=error op=session | SqliteError SQLITE_ERROR");
    expect(err.join("\n")).not.toContain("portal: session_check db error");
    expect(hasGuestsHandle(env)).toBe(false);
    sabotage(env, "sessions");
    expect(sessionRole(env, { owner: t.owner }, deps())).toBeNull();
    expect(err.join("\n")).toContain("portal: session_check db error | SqliteError SQLITE_ERROR");
  });

  it("a guest logout fault is guests_db=error op=logout and keeps the owner handle", async () => {
    const s = await sink();
    const env = envFor(s.port);
    const t = await sessions(env, s);
    const probe = countingDeps();
    expect(hasSession(env, t.owner, probe.deps)).toBe(true);
    closeGuestsDbs();
    const raw = new Database(guestsDbPath(env)!);
    raw.exec("DROP TABLE guest_sessions");
    raw.close();
    openGuestsWriter(env);
    endGuestSession(env, t.guest, probe.deps);
    expect(err.join("\n")).toContain("portal: guests_db=error op=logout | SqliteError SQLITE_ERROR");
    expect(err.join("\n")).not.toContain("portal: logout db error");
    expect(hasGuestsHandle(env)).toBe(false);
    expect(hasSession(env, t.owner, probe.deps)).toBe(true);
    // the owner handle opened by `sessions` was kept: no reopen through the counting opener
    expect(probe.opens()).toBe(0);
  });
});

// ---- demo login (demo-account phase 2) ----

const DEMO = "zzdemo-a@visitor.invalid";
/** A demo contact with a fresh login token (creates `demo.db`). */
function seedDemo(env: Record<string, string | undefined>, address = DEMO): string {
  const r = requestDemoLink(openDemoWriter(env), address, T0);
  if (!r.ok) throw new Error("seed demo");
  return r.token;
}
function demoSession(env: Record<string, string | undefined>, address = DEMO): string {
  const r = confirmLoginLink(env, seedDemo(env, address), deps());
  return r.ok ? r.sessionToken : "unconfirmed";
}

describe("confirmLoginLink for a demo token", () => {
  it("confirms a demo token into a seven-day demo session and logs role=demo", () => {
    const env = envFor(1);
    const r = confirmLoginLink(env, seedDemo(env), deps());
    expect(r).toMatchObject({ ok: true, role: "demo", maxAgeSeconds: DEMO_SESSION_DAYS * 24 * 3600 });
    expect(DEMO_SESSION_DAYS * 24 * 3600).toBe(604800);
    expect(lineWords(out, "portal: login_confirm")).toEqual(["portal: login_confirm result=ok role=demo"]);
    expect(confirmLoginLink(env, seedDemo(env, "zzdemo-b@visitor.invalid"), deps())).toMatchObject({ ok: true, role: "demo" });
  });

  it("is invalid without demo.db and creates no file", () => {
    const env = envFor(1);
    expect(confirmLoginLink(env, "some-token", deps())).toEqual({ ok: false, reason: "invalid" });
    expect(existsSync(demoDbPath(env)!)).toBe(false);
  });

  it("an owner or guest token never reaches the demo store", async () => {
    const s = await sink();
    const env = envFor(s.port);
    const spy = vi.fn();
    const d = { ...deps(), openDemoDb: ((e: never) => (spy(), openDemoWriter(e))) as never };
    await requestLoginLink(env, {}, deps());
    expect(confirmLoginLink(env, tokenOf(linkOf(s.raws[0]!)), d)).toMatchObject({ role: "owner" });
    expect(confirmLoginLink(env, seedGuest(env).token, d)).toMatchObject({ role: "guest" });
    expect(spy).not.toHaveBeenCalled();
  });

  it("a demo-store fault in confirm is demo_db=error op=confirm and answers busy", () => {
    const env = envFor(1);
    seedDemo(env);
    closeDemoDbs();
    const raw = new Database(demoDbPath(env)!);
    raw.exec("DROP TABLE tokens");
    raw.close();
    expect(confirmLoginLink(env, "some-token", deps())).toEqual({ ok: false, reason: "busy" });
    expect(err.join("\n")).toContain("portal: demo_db=error op=confirm | SqliteError SQLITE_ERROR");
  });
});

describe("sessionRole with a demo cookie", () => {
  it("owner beats guest beats demo, demo alone is demo", async () => {
    const s = await sink();
    const env = envFor(s.port);
    await requestLoginLink(env, {}, deps());
    const owner = confirmLoginLink(env, tokenOf(linkOf(s.raws[0]!)), deps());
    const guest = confirmLoginLink(env, seedGuest(env).token, deps());
    if (!owner.ok || !guest.ok) throw new Error("sessions");
    const demo = demoSession(env);
    expect(sessionRole(env, { demo }, deps())).toBe("demo");
    expect(sessionRole(env, { owner: owner.sessionToken, demo }, deps())).toBe("owner");
    expect(sessionRole(env, { guest: guest.sessionToken, demo }, deps())).toBe("guest");
    expect(sessionRole(env, { owner: owner.sessionToken, guest: guest.sessionToken, demo }, deps())).toBe("owner");
    expect(sessionRole(env, { owner: "nope", guest: "nope", demo }, deps())).toBe("demo");
    expect(sessionRole(env, { demo: guest.sessionToken }, deps())).toBeNull();
    expect(sessionRole(env, { guest: demo }, deps())).toBeNull();
  });

  it("falls through to demo when guests.db does not exist", () => {
    const env = envFor(1);
    const demo = demoSession(env);
    expect(existsSync(guestsDbPath(env)!)).toBe(false);
    expect(sessionRole(env, { guest: "stale", demo }, deps())).toBe("demo");
  });

  it("a guest-store fault with a demo cookie still fails closed", async () => {
    const env = envFor(1);
    const g = confirmLoginLink(env, seedGuest(env).token, deps());
    if (!g.ok) throw new Error("guest");
    const demo = demoSession(env);
    closeGuestsDbs();
    const raw = new Database(guestsDbPath(env)!);
    raw.exec("DROP TABLE guest_sessions");
    raw.close();
    expect(sessionRole(env, { guest: g.sessionToken, demo }, deps())).toBeNull();
    expect(err.join("\n")).toContain("portal: guests_db=error op=session");
  });

  it("an unknown, expired or ended demo session gives null; no demo.db gives null and creates none", () => {
    const env = envFor(1);
    expect(sessionRole(env, { demo: "tok" }, deps())).toBeNull();
    expect(existsSync(demoDbPath(env)!)).toBe(false);
    const demo = demoSession(env);
    expect(sessionRole(env, { demo: "nope" }, deps())).toBeNull();
    clock = new Date(T0.getTime() + (DEMO_SESSION_DAYS + 1) * 86_400_000);
    expect(sessionRole(env, { demo }, deps())).toBeNull();
    clock = T0;
    endDemoSession(env, demo, deps());
    expect(sessionRole(env, { demo }, deps())).toBeNull();
  });

  it("a demo-store fault is null with demo_db=error op=session, and a logout fault op=logout", () => {
    const env = envFor(1);
    const demo = demoSession(env);
    closeDemoDbs();
    const raw = new Database(demoDbPath(env)!);
    raw.exec("DROP TABLE sessions");
    raw.close();
    expect(sessionRole(env, { demo }, deps())).toBeNull();
    expect(err.join("\n")).toContain("portal: demo_db=error op=session | SqliteError SQLITE_ERROR");
    endDemoSession(env, demo, deps());
    expect(err.join("\n")).toContain("portal: demo_db=error op=logout | SqliteError SQLITE_ERROR");
  });
});
