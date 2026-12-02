import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MailTransport } from "../mail/smtp";
import { resetPortalLog } from "../portal/log";
import { resetPublicFormWindows } from "../portal/public-form";
import { handleTesterRequest, type TesterDeps } from "./door";

const T0 = new Date("2026-11-30T10:00:00.000Z").getTime();
const PUBLIC = "https://portal.invalid";
const ADDRESS = "Leak.Probe@Example.org";
const NOTE = "zzsecretnote-4471 prosze o dostep";

let env: Record<string, string | undefined>;
let clock: number;
let logged: string[];
let sendMail: ReturnType<typeof vi.fn>;
let transport: MailTransport;

const deps = (extra: Partial<TesterDeps> = {}): TesterDeps => ({ env, now: () => new Date(clock), transport, ...extra });
const json = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://127.0.0.1:3100/api/tester-request", {
    method: "POST",
    headers: { "content-type": "application/json", origin: PUBLIC, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const ok = (extra: Record<string, unknown> = {}) => ({ email: ADDRESS, note: NOTE, consent: true, website: "", ...extra });
const call = (body: unknown, headers: Record<string, string> = {}, d: Partial<TesterDeps> = {}) =>
  handleTesterRequest(json(body, headers), deps(d));
const words = () => logged.filter((l) => l.startsWith("portal: tester_request="));
const err = (code: string, command: string | undefined, responseCode?: number) =>
  Object.assign(new Error("secret reply text"), { code, command, ...(responseCode ? { responseCode } : {}) });
const failing = (e: unknown): MailTransport => ({ sendMail: vi.fn(async () => Promise.reject(e)) }) as unknown as MailTransport;

beforeEach(() => {
  env = {
    PORTAL_PUBLIC_URL: PUBLIC,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "2525",
    SMTP_USER: "zzuser-7731",
    SMTP_PASS: "zzpass-Q9x2k",
    MAIL_FROM: "zzfrom@sender.invalid",
    AI_DIGEST_ROOT: "/nonexistent-tester-root",
  };
  clock = T0;
  logged = [];
  sendMail = vi.fn(async () => undefined);
  transport = { sendMail } as unknown as MailTransport;
  resetPublicFormWindows();
  resetPortalLog();
  for (const m of ["log", "error", "warn", "info"] as const)
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(" ")));
});
afterEach(() => vi.restoreAllMocks());

describe("POST tester-request", () => {
  it("sends one mail to the contact inbox with Reply-To the normalised address and answers 202 {}", async () => {
    const res = await call(ok());
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("{}");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(sendMail).toHaveBeenCalledTimes(1);
    const m = sendMail.mock.calls[0]![0] as { from: string; to: string; replyTo: string; subject: string; text: string };
    expect(m).toMatchObject({ from: "zzfrom@sender.invalid", to: "hello@ariom.cloud", replyTo: "leak.probe@example.org" });
    expect(m.subject).toBe("AI Digest — zgłoszenie do testów");
    expect(m.text).toContain(NOTE);
    expect(words()).toEqual(["portal: tester_request=accepted"]);
  });

  it.each([
    ["content type", () => json("{}", { "content-type": "text/plain" }), 415, "bad_type"],
    ["body size", () => json("x".repeat(4097)), 413, "too_large"],
    ["body shape", () => json("not json"), 400, "bad_body"],
    ["missing email", () => json({ consent: true }), 400, "bad_body"],
    ["origin", () => json(ok(), { origin: "https://evil.invalid" }), 403, "origin cause=mismatch"],
    ["consent", () => json(ok({ consent: false })), 400, "consent"],
    ["address", () => json(ok({ email: "not an address" })), 400, "invalid"],
    ["note length", () => json(ok({ note: "x".repeat(501) })), 400, "note"],
    ["note NUL", () => json(ok({ note: "a\u0000b" })), 400, "note"],
    ["note control", () => json(ok({ note: "a\u0007b" })), 400, "note"],
  ])("refuses %s and sends nothing", async (_n, req, status, reason) => {
    const res = await handleTesterRequest(req(), deps());
    expect(res.status).toBe(status);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(sendMail).not.toHaveBeenCalled();
    expect(words()).toEqual([`portal: tester_request=refused reason=${reason}`]);
  });

  it.each([
    ["a foreign origin", { origin: "https://evil.invalid" }, "mismatch"],
    ["the literal null", { origin: "null" }, "null"],
  ])("names the origin cause for %s and never logs the header value", async (_n, headers, cause) => {
    const res = await call(ok(), headers);
    expect(res.status).toBe(403);
    expect(words()).toEqual([`portal: tester_request=refused reason=origin cause=${cause}`]);
    expect(logged.join("\n")).not.toContain("evil.invalid");
  });

  it("names cause=absent when the Origin header is missing", async () => {
    const bare = new Request("http://127.0.0.1:3100/api/tester-request", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(ok()),
    });
    expect((await handleTesterRequest(bare, deps())).status).toBe(403);
    expect(words()).toEqual(["portal: tester_request=refused reason=origin cause=absent"]);
  });

  it("accepts a note of 500 characters and normalises line breaks", async () => {
    expect((await call(ok({ note: `${"x".repeat(490)}\r\nabc` }))).status).toBe(202);
    const m = sendMail.mock.calls[0]![0] as { text: string };
    expect(m.text).not.toContain("\r");
  });

  it("answers 503 on missing configuration before the origin check", async () => {
    const res = await call(ok(), { origin: "https://evil.invalid" }, { env: { ...env, SMTP_HOST: undefined } });
    expect(res.status).toBe(503);
    expect(words()).toEqual(["portal: tester_request=unavailable reason=config"]);
  });

  it.each([
    ["a foreign origin", { origin: "https://evil.invalid" }],
    ["the literal null", { origin: "null" }],
    ["an absent origin", { origin: "" }],
    ["the own origin", { origin: PUBLIC }],
  ])("a filled honeypot with %s answers 202 as a bot, never as an origin refusal", async (_n, headers) => {
    const h: Record<string, string> = { ...headers };
    const req = json(ok({ website: "bot.invalid" }), h);
    if (h.origin === "") req.headers.delete("origin");
    const res = await handleTesterRequest(req, deps());
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("{}");
    expect(words()).toEqual(["portal: tester_request=refused reason=bot"]);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("missing configuration beats a filled honeypot (config first)", async () => {
    const res = await call(ok({ website: "bot.invalid" }), { origin: "https://evil.invalid" }, { env: { ...env, SMTP_HOST: undefined } });
    expect(res.status).toBe(503);
    expect(words()).toEqual(["portal: tester_request=unavailable reason=config"]);
  });

  it("a filled honeypot answers 202, sends nothing and spends no window slot", async () => {
    for (let i = 0; i < 10; i++) expect((await call(ok({ website: "bot.invalid" }))).status).toBe(202);
    expect(sendMail).not.toHaveBeenCalled();
    expect(words()[0]).toBe("portal: tester_request=refused reason=bot");
    for (let i = 0; i < 5; i++) expect((await call(ok())).status).toBe(202);
  });

  it("answers 429 for the 6th accepted request in an hour and reopens after 60 minutes; refusals spend nothing", async () => {
    for (let i = 0; i < 3; i++) await call(ok({ consent: false }));
    for (let i = 0; i < 5; i++) expect((await call(ok())).status).toBe(202);
    const res = await call(ok());
    expect(res.status).toBe(429);
    expect(sendMail).toHaveBeenCalledTimes(5);
    expect(words().at(-1)).toBe("portal: tester_request=capped reason=window");
    clock = T0 + 30 * 60_000;
    expect((await call(ok())).status).toBe(429);
    clock = T0 + 60 * 60_000;
    expect((await call(ok())).status).toBe(202);
  });

  it("a certain SMTP failure answers 502 and logs failed with code, stage and error name", async () => {
    const res = await call(ok(), {}, { transport: failing(err("EENVELOPE", "RCPT TO", 550)) });
    expect(res.status).toBe(502);
    expect(words()).toEqual(["portal: tester_request=failed smtp=550 stage=rcpt | Error EENVELOPE"]);
  });

  it("a lost reply answers 202 and logs uncertain", async () => {
    const res = await call(ok(), {}, { transport: failing(err("ETIMEDOUT", "CONN")) });
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("{}");
    expect(words()).toEqual(["portal: tester_request=uncertain stage=conn | Error ETIMEDOUT"]);
  });

  it("builds its own transport with bounded timeouts when none is injected", async () => {
    const smtp = await import("../mail/smtp");
    const made = vi.spyOn(smtp, "createTransport").mockReturnValue({ sendMail, close: vi.fn() } as unknown as MailTransport);
    const res = await handleTesterRequest(json(ok()), { env, now: () => new Date(clock) });
    expect(res.status).toBe(202);
    expect(made.mock.calls[0]![1]).toEqual({ connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
  });

  it("no journal line carries the address, its local part or any note text", async () => {
    await call(ok());
    await call(ok({ consent: false }));
    await call(ok({ note: "x".repeat(501) }));
    await call(ok(), {}, { transport: failing(err("EENVELOPE", "RCPT TO", 550)) });
    await call(ok(), {}, { transport: failing(err("ETIMEDOUT", "CONN")) });
    await call(ok({ website: "bot" }));
    const text = logged.join("\n").toLowerCase();
    for (const probe of ["leak.probe", "example.org", "zzsecretnote", "secret reply text", "prosze o dostep"]) expect(text).not.toContain(probe);
  });
});
