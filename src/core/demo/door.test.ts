import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_LINK_LIMITS, closeDemoDbs, consumeToken, demoDbPath, openDemoWriter } from "../db/demo";
import { clearReadOnlyHandles } from "../db/read-only";
import type { MailTransport } from "../mail/smtp";
import { resetPortalLog } from "../portal/log";
import { resetPublicFormWindows } from "../portal/public-form";
import { demoDoorStatus, handleDemoRequest, type DemoDoorDeps } from "./door";

const T0 = new Date("2026-12-04T10:00:00.000Z").getTime();
const PUBLIC = "https://portal.invalid";
const ADDRESS = "Leak.Probe@Example.org";

let root: string;
let env: Record<string, string | undefined>;
let clock: number;
let logged: string[];
let sendMail: ReturnType<typeof vi.fn>;
let transport: MailTransport;
let tasks: (() => Promise<void>)[];

const deps = (extra: Partial<DemoDoorDeps> = {}): DemoDoorDeps => ({
  env,
  now: () => new Date(clock),
  transport,
  schedule: (t) => void tasks.push(t),
  ...extra,
});
const json = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://127.0.0.1:3100/api/demo/request", {
    method: "POST",
    headers: { "content-type": "application/json", origin: PUBLIC, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const ok = (extra: Record<string, unknown> = {}) => ({ email: ADDRESS, consent: true, website: "", ...extra });
const call = (body: unknown, headers: Record<string, string> = {}, d: Partial<DemoDoorDeps> = {}) => handleDemoRequest(json(body, headers), deps(d));
const runTasks = async () => {
  const run = tasks.splice(0);
  for (const t of run) await t();
};
const words = () => logged.filter((l) => l.startsWith("portal: demo_request="));
const err = (code: string, command: string | undefined, responseCode?: number) =>
  Object.assign(new Error("secret reply text"), { code, command, ...(responseCode ? { responseCode } : {}) });
const failing = (e: unknown): MailTransport => ({ sendMail: vi.fn(async () => Promise.reject(e)) }) as unknown as MailTransport;
const storeExists = () => existsSync(demoDbPath(env)!);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "demo-door-"));
  env = {
    PORTAL_DEMO: "1",
    PORTAL_PUBLIC_URL: PUBLIC,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "2525",
    SMTP_USER: "zzuser-7731",
    SMTP_PASS: "zzpass-Q9x2k",
    MAIL_FROM: "zzfrom@sender.invalid",
    AI_DIGEST_ROOT: root,
  };
  clock = T0;
  logged = [];
  tasks = [];
  sendMail = vi.fn(async () => undefined);
  transport = { sendMail } as unknown as MailTransport;
  resetPublicFormWindows();
  resetPortalLog();
  for (const m of ["log", "error", "warn", "info"] as const)
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(" ")));
});
afterEach(() => {
  vi.restoreAllMocks();
  closeDemoDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("GET /api/demo/request", () => {
  it("answers open from the switch and never opens the store", async () => {
    const on = demoDoorStatus(env);
    expect(on.status).toBe(200);
    expect(await on.json()).toEqual({ open: true });
    expect(on.headers.get("cache-control")).toBe("private, no-store");
    const off = demoDoorStatus({ ...env, PORTAL_DEMO: undefined });
    expect(await off.json()).toEqual({ open: false });
    expect(demoDoorStatus({ ...env, PORTAL_DEMO: "true" }).status).toBe(200);
    expect(await demoDoorStatus({ ...env, PORTAL_DEMO: "true" }).json()).toEqual({ open: false });
    expect(storeExists()).toBe(false);
  });
});

describe("POST /api/demo/request", () => {
  it("answers 202 {} before the mail runs, then sends one mail to the normalised address with a link whose token consumes", async () => {
    const res = await call(ok());
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("{}");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(sendMail).not.toHaveBeenCalled();
    expect(words()).toEqual(["portal: demo_request=accepted"]);
    await runTasks();
    expect(sendMail).toHaveBeenCalledTimes(1);
    const m = sendMail.mock.calls[0]![0] as { from: string; to: string; subject: string; text: string };
    expect(m).toMatchObject({ from: "zzfrom@sender.invalid", to: "leak.probe@example.org" });
    expect(m.subject).toBe("AI Digest — link do demo");
    const token = new URL(/https:\/\/portal\.invalid\/login\/verify\?token=\S+?(?=[\s.]|$)/.exec(m.text)![0]).searchParams.get("token")!;
    const session = consumeToken(openDemoWriter(env), token, new Date(clock));
    expect(session).not.toBe("invalid");
    expect(logged.join("\n")).not.toContain(token);
  });

  it.each([
    ["content type", () => json("{}", { "content-type": "text/plain" }), 415, "bad_type"],
    ["body size", () => json("x".repeat(4097)), 413, "too_large"],
    ["body shape", () => json("not json"), 400, "bad_body"],
    ["missing email", () => json({ consent: true }), 400, "bad_body"],
    ["origin", () => json(ok(), { origin: "https://evil.invalid" }), 403, "origin cause=mismatch"],
    ["consent", () => json(ok({ consent: false })), 400, "consent"],
    ["address", () => json(ok({ email: "not an address" })), 400, "invalid"],
  ])("refuses %s with one journal line, sends nothing and writes no store", async (_n, req, status, reason) => {
    const res = await handleDemoRequest(req(), deps());
    expect(res.status).toBe(status);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    await runTasks();
    expect(sendMail).not.toHaveBeenCalled();
    expect(words()).toEqual([`portal: demo_request=refused reason=${reason}`]);
    expect(storeExists()).toBe(false);
  });

  it("names the origin cause for the literal null and an absent header, never the value", async () => {
    expect((await call(ok(), { origin: "null" })).status).toBe(403);
    const bare = new Request("http://127.0.0.1:3100/api/demo/request", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(ok()),
    });
    expect((await handleDemoRequest(bare, deps())).status).toBe(403);
    expect(words()).toEqual(["portal: demo_request=refused reason=origin cause=null", "portal: demo_request=refused reason=origin cause=absent"]);
    await call(ok(), { origin: "https://evil.invalid" });
    expect(logged.join("\n")).not.toContain("evil.invalid");
  });

  it("with the switch off answers 404 first, logs `disabled` and creates no store", async () => {
    for (const body of [ok(), "not json"]) {
      const res = await handleDemoRequest(json(body), deps({ env: { ...env, PORTAL_DEMO: undefined } }));
      expect(res.status).toBe(404);
      expect(res.headers.get("cache-control")).toBe("private, no-store");
    }
    expect(words()).toEqual(["portal: demo_request=refused reason=disabled", "portal: demo_request=refused reason=disabled"]);
    expect(storeExists()).toBe(false);
    await runTasks();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("answers 503 on missing configuration before the honeypot and the origin check", async () => {
    const e = { ...env, SMTP_HOST: undefined };
    const res = await call(ok({ website: "bot.invalid" }), { origin: "https://evil.invalid" }, { env: e });
    expect(res.status).toBe(503);
    expect(words()).toEqual(["portal: demo_request=unavailable reason=config"]);
    expect(storeExists()).toBe(false);
  });

  it.each([
    ["a foreign origin", { origin: "https://evil.invalid" }],
    ["the literal null", { origin: "null" }],
    ["the own origin", { origin: PUBLIC }],
  ])("a filled honeypot with %s answers 202 as a bot and writes nothing", async (_n, headers) => {
    const res = await call(ok({ website: "bot.invalid" }), headers);
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("{}");
    expect(words()).toEqual(["portal: demo_request=refused reason=bot"]);
    expect(storeExists()).toBe(false);
    await runTasks();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("a request with no consent writes nothing to the store, not only a 400", async () => {
    expect((await call(ok({ consent: undefined }))).status).toBe(400);
    expect((await call(ok({ consent: "true" }))).status).toBe(400);
    expect(storeExists()).toBe(false);
  });

  it("the 11th request of one process in ten minutes is 429 {state: full} and not counted", async () => {
    for (let i = 0; i < 10; i++) expect((await call(ok({ email: `a${i}@example.org` }))).status).toBeLessThan(500);
    const res = await call(ok({ email: "z@example.org" }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ state: "full" });
    expect(words().at(-1)).toBe("portal: demo_request=capped reason=window");
  });

  it("the 4th request for one address in 24 hours is 429 {state: full} `capped reason=contact` and writes no new row", async () => {
    for (let i = 0; i < DEMO_LINK_LIMITS.perContact24h; i++) {
      clock += 11 * 60_000;
      expect((await call(ok())).status).toBe(202);
    }
    clock += 11 * 60_000;
    const res = await call(ok());
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ state: "full" });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(words().at(-1)).toBe("portal: demo_request=capped reason=contact");
    await runTasks();
    expect(sendMail).toHaveBeenCalledTimes(3);
  });

  it("the 11th link in 24 hours across addresses is `capped reason=global`", async () => {
    for (let i = 0; i < DEMO_LINK_LIMITS.global24h; i++) {
      clock += 11 * 60_000;
      expect((await call(ok({ email: `person${i}@example.org` }))).status).toBe(202);
    }
    clock += 11 * 60_000;
    const res = await call(ok({ email: "late@example.org" }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ state: "full" });
    expect(words().at(-1)).toBe("portal: demo_request=capped reason=global");
    await runTasks();
    expect(sendMail).toHaveBeenCalledTimes(10);
  });

  it("a store fault is 503 `unavailable reason=store` and sends nothing", async () => {
    const res = await call(ok(), {}, {
      openWriter: () => {
        throw Object.assign(new Error("disk"), { code: "SQLITE_CANTOPEN" });
      },
    });
    expect(res.status).toBe(503);
    expect(words()).toEqual(["portal: demo_request=unavailable reason=store"]);
    await runTasks();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("an RCPT 550 is `rejected smtp=550`, a connection fault is `failed stage=conn`", async () => {
    await call(ok(), {}, { transport: failing(err("EENVELOPE", "RCPT TO", 550)) });
    await runTasks();
    expect(words().at(-1)).toBe("portal: demo_request=rejected smtp=550");
    clock += 11 * 60_000;
    await call(ok({ email: "other@example.org" }), {}, { transport: failing(err("ECONNREFUSED", undefined)) });
    await runTasks();
    expect(words().at(-1)).toMatch(/^portal: demo_request=failed stage=conn \| Error ECONNREFUSED$/);
  });

  it("no journal line carries an address, a token or reply text", async () => {
    await call(ok());
    await runTasks();
    await call(ok({ email: "x@example.org" }), {}, { transport: failing(err("EENVELOPE", "RCPT TO", 550)) });
    await runTasks();
    await call(ok({ email: "y@example.org" }), {}, { transport: failing(err("ECONNREFUSED", undefined)) });
    await runTasks();
    const text = words().join("\n");
    expect(text.length).toBeGreaterThan(20);
    for (const v of ["@", "example.org", "leak", "secret reply text", "zzpass", "zzuser"]) expect(text.toLowerCase()).not.toContain(v);
  });
});
