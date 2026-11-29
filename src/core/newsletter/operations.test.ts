import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startSink, type Sink } from "../guests/test-support";
import {
  CONFIRM_TTL_DAYS,
  SIGNUP_LIMITS,
  closeNewsletterDbs,
  newsletterDbPath,
  openNewsletterWriter,
} from "../db/newsletter";
import { clearReadOnlyHandles } from "../db/read-only";
import { createTransport, readTransportConfig, type MailTransport } from "../mail/smtp";
import {
  confirmSubscription,
  pruneNewsletter,
  removeSubscriber,
  signup,
  subscriberCounts,
  unsubscribeSubscription,
  type NewsletterDeps,
} from "./operations";

const T0 = new Date("2026-11-29T10:00:00.000Z");
const DAY = 86_400_000;
const addr = (n: number | string) => `zzsub-${n}@reader.invalid`;
const LEAK = "leak-probe@example.org";

let sink: Sink;
let root: string;
let env: Record<string, string | undefined>;
let transport: MailTransport;
let logged: string[];

beforeEach(async () => {
  sink = await startSink();
  root = mkdtempSync(join(tmpdir(), "newsletter-ops-"));
  env = {
    AI_DIGEST_ROOT: root,
    PORTAL_PUBLIC_URL: "https://portal.invalid",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(sink.port),
    SMTP_USER: "zzuser-7731",
    SMTP_PASS: "zzpass-Q9x2k",
    MAIL_FROM: "zzfrom@sender.invalid",
  };
  const cfg = readTransportConfig(env);
  if (!cfg.ok) throw new Error("test config");
  transport = createTransport(cfg.config, { tls: { rejectUnauthorized: false } });
  logged = [];
  for (const m of ["log", "error", "warn", "info"] as const) vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(" ")));
});
afterEach(async () => {
  closeNewsletterDbs();
  clearReadOnlyHandles();
  vi.restoreAllMocks();
  await sink.close();
  rmSync(root, { recursive: true, force: true });
});

const deps = (over: Partial<NewsletterDeps> = {}): NewsletterDeps => ({ now: () => T0, transport, ...over });
const links = (source: string) => {
  const flat = source.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_m, h: string) => String.fromCharCode(parseInt(h, 16)));
  return {
    confirm: /\/newsletter\/confirm\?token=([A-Za-z0-9_-]+)/.exec(flat)?.[1] ?? null,
    unsubscribe: /\/newsletter\/unsubscribe\?token=([A-Za-z0-9_-]+)/.exec(flat)?.[1] ?? null,
  };
};
const signedUp = async (address: string) => {
  const r = await signup(env, { address }, deps());
  expect(r.answer).toBe("accepted");
  await r.send!();
  return links(sink.sources[sink.sources.length - 1]!);
};

describe("signup", () => {
  it("accepts a new address, stores it pending, and sends one mail with working links only when send runs", async () => {
    const r = await signup(env, { address: ` ${addr("A").toUpperCase()} ` }, deps());
    expect(r.answer).toBe("accepted");
    expect(sink.sources).toHaveLength(0); // the 202 is answered before the mail
    expect(await r.send!()).toEqual({ ok: true });
    expect(sink.rcpt).toEqual([[addr("a")]]);
    const l = links(sink.sources[0]!);
    expect(l.confirm).not.toBeNull();
    expect(l.unsubscribe).not.toBeNull();
    expect(sink.sources[0]).toContain("https://portal.invalid/newsletter/confirm?token=");
    expect(confirmSubscription(env, l.confirm, deps())).toBe("ok");
    expect(subscriberCounts(env, deps())).toMatchObject({ state: "ok", confirmed: 1, pending: 0 });
  });

  it("answers accepted with no send for a quiet repeat and for a confirmed address", async () => {
    const l = await signedUp(addr("a"));
    const again = await signup(env, { address: addr("a") }, deps());
    expect(again).toEqual({ answer: "accepted" });
    expect(confirmSubscription(env, l.confirm, deps())).toBe("ok");
    expect(await signup(env, { address: addr("a") }, deps())).toEqual({ answer: "accepted" });
  });

  it("answers invalid for a bad address and creates nothing", async () => {
    expect((await signup(env, { address: "not an address" }, deps())).answer).toBe("invalid");
    expect((await signup(env, { address: 5 }, deps())).answer).toBe("invalid");
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
  });

  it("answers unavailable before any store access when the transport or the public URL is missing", async () => {
    for (const drop of ["SMTP_HOST", "SMTP_PASS", "MAIL_FROM", "PORTAL_PUBLIC_URL"]) {
      const bad = { ...env, [drop]: undefined };
      expect(await signup(bad, { address: addr("a") }, deps())).toEqual({ answer: "unavailable" });
    }
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
  });

  it("answers capped at the global cap for every address", async () => {
    for (let i = 0; i < SIGNUP_LIMITS.global24h; i++) expect((await signup(env, { address: addr(i) }, deps())).answer).toBe("accepted");
    expect(await signup(env, { address: addr("new") }, deps())).toEqual({ answer: "capped" });
    expect(await signup(env, { address: addr(0) }, deps())).toEqual({ answer: "capped" });
  });

  it("a store fault is unavailable", async () => {
    const r = await signup(env, { address: addr("a") }, deps({ openWriter: () => { throw Object.assign(new Error("x"), { code: "SQLITE_BUSY" }); } }));
    expect(r).toEqual({ answer: "unavailable" });
  });

  it("send classifies the transport error: only a RCPT TO 550-554 is rejected, everything else is failed with a stage", async () => {
    const fail = (e: unknown) => deps({ transport: { sendMail: async () => { throw e; } } as unknown as MailTransport });
    const run = async (e: unknown) => {
      const r = await signup(env, { address: addr(Math.random().toString(36).slice(2)) }, fail(e));
      return r.send!();
    };
    const err = (code: string | undefined, command: string | undefined, responseCode?: number) =>
      Object.assign(new Error("x"), { ...(code ? { code } : {}), ...(command ? { command } : {}), ...(responseCode ? { responseCode } : {}) });
    expect(await run(err("EENVELOPE", "RCPT TO", 553))).toMatchObject({ ok: false, smtp: "553", rejected: true });
    expect(await run(err("EENVELOPE", "MAIL FROM", 550))).toMatchObject({ ok: false, smtp: "550", stage: "mail" });
    expect(await run(err("EENVELOPE", "RCPT TO", 450))).toMatchObject({ ok: false, smtp: "450", stage: "rcpt" });
    expect(await run(err("EMESSAGE", "DATA", 554))).toMatchObject({ ok: false, smtp: "554", stage: "data" });
    expect(await run(err("EAUTH", "AUTH PLAIN", 535))).toMatchObject({ ok: false, smtp: "535", stage: "auth" });
    expect(await run(err("ECONNECTION", undefined))).toMatchObject({ ok: false, stage: "conn" });
    expect(await run(err("ETIMEDOUT", undefined))).toMatchObject({ ok: false, stage: "conn" });
    expect(await run(new Error("odd"))).toMatchObject({ ok: false, stage: "other" });
    const withError = (await run(err("EAUTH", "AUTH PLAIN", 535))) as { error?: unknown };
    expect(withError.error).toBeInstanceOf(Error);
    expect((await run(err("EENVELOPE", "MAIL FROM", 550)) as { rejected?: boolean }).rejected).toBeUndefined();
  });

  it("a sender refusal by a real SMTP server is failed at the mail stage, not rejected", async () => {
    await sink.close();
    sink = await startSink({ onMailFrom: true });
    env.SMTP_PORT = String(sink.port);
    const cfg = readTransportConfig(env);
    if (!cfg.ok) throw new Error("test config");
    const real = createTransport(cfg.config, { tls: { rejectUnauthorized: false } });
    const r = await signup(env, { address: addr("mf") }, deps({ transport: real }));
    expect(await r.send!()).toMatchObject({ ok: false, smtp: "550", stage: "mail" });
  });

  it("send reports the SMTP code and marks a recipient refusal as rejected", async () => {
    const r = await signup(env, { address: "zzreject-1@reader.invalid" }, deps());
    expect(r.answer).toBe("accepted");
    expect(await r.send!()).toEqual({ ok: false, smtp: "550", rejected: true });
  });
});

describe("confirm, unsubscribe, remove", () => {
  it("confirm answers per state and an absent store answers unknown without creating it", () => {
    expect(confirmSubscription(env, "whatever", deps())).toBe("unknown");
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
  });

  it("confirm: expired after seven days, unknown for a bad or over-long token", async () => {
    const l = await signedUp(addr("a"));
    expect(confirmSubscription(env, "x".repeat(201), deps())).toBe("unknown");
    expect(confirmSubscription(env, 7, deps())).toBe("unknown");
    expect(confirmSubscription(env, l.confirm, deps({ now: () => new Date(T0.getTime() + (CONFIRM_TTL_DAYS + 1) * DAY) }))).toBe("expired");
  });

  it("unsubscribe is ok once, then unknown; an absent store is unknown", async () => {
    expect(unsubscribeSubscription(env, "abc", deps())).toBe("unknown");
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
    const l = await signedUp(addr("a"));
    expect(unsubscribeSubscription(env, l.unsubscribe, deps())).toBe("ok");
    expect(unsubscribeSubscription(env, l.unsubscribe, deps())).toBe("unknown");
  });

  it("removeSubscriber normalises, answers ok/not_found/invalid, and absent is not_found", async () => {
    expect(removeSubscriber(env, addr("a"), deps())).toBe("not_found");
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
    await signedUp(addr("a"));
    expect(removeSubscriber(env, "nope", deps())).toBe("invalid");
    expect(removeSubscriber(env, ` ${addr("A")} `, deps())).toBe("ok");
    expect(removeSubscriber(env, addr("a"), deps())).toBe("not_found");
  });

  it("every writer fault reaches onFault before it becomes busy or failed (OB-345)", async () => {
    const l = await signedUp(addr("a"));
    const seen: unknown[] = [];
    const onFault = (e: unknown) => void seen.push(e);
    const busy = () => { throw Object.assign(new Error("b"), { code: "SQLITE_BUSY" }); };
    const bad = () => { throw new Error("x"); };
    expect(confirmSubscription(env, l.confirm, deps({ openWriter: bad, onFault }))).toBe("failed");
    expect(unsubscribeSubscription(env, l.unsubscribe, deps({ openWriter: busy, onFault }))).toBe("busy");
    expect(removeSubscriber(env, addr("a"), deps({ openWriter: bad, onFault }))).toBe("failed");
    expect(seen).toHaveLength(3);
  });

  it("no root is failed with reason no_root; an absent file is the absent value with reason no_store", () => {
    const reasons: string[] = [];
    const onReason = (r: string) => void reasons.push(r);
    const noRoot = { ...env, AI_DIGEST_ROOT: undefined };
    expect(newsletterDbPath(noRoot)).toBeNull();
    expect(confirmSubscription(noRoot, "t", deps({ onReason }))).toBe("failed");
    expect(unsubscribeSubscription(noRoot, "t", deps({ onReason }))).toBe("failed");
    expect(removeSubscriber(noRoot, addr("a"), deps({ onReason }))).toBe("failed");
    expect(reasons).toEqual(["no_root", "no_root", "no_root"]);
    reasons.length = 0;
    expect(confirmSubscription(env, "t", deps({ onReason }))).toBe("unknown");
    expect(unsubscribeSubscription(env, "t", deps({ onReason }))).toBe("unknown");
    expect(removeSubscriber(env, addr("a"), deps({ onReason }))).toBe("not_found");
    expect(reasons).toEqual(["no_store", "no_store", "no_store"]);
  });

  it("a writer fault is busy for SQLITE_BUSY and failed otherwise", async () => {
    await signedUp(addr("a"));
    const busy = () => { throw Object.assign(new Error("x"), { code: "SQLITE_BUSY" }); };
    const bad = () => { throw new Error("x"); };
    expect(removeSubscriber(env, addr("a"), deps({ openWriter: busy }))).toBe("busy");
    expect(removeSubscriber(env, addr("a"), deps({ openWriter: bad }))).toBe("failed");
  });
});

describe("counts and prune", () => {
  it("absent store: counts and prune answer absent and create nothing", () => {
    expect(subscriberCounts(env, deps())).toMatchObject({ state: "absent", confirmed: 0, pending: 0 });
    expect(pruneNewsletter(env, deps())).toMatchObject({ state: "absent", deleted: 0 });
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
  });

  it("prune deletes expired pending rows and reports the remaining counts", async () => {
    await signedUp(addr("a"));
    const later = deps({ now: () => new Date(T0.getTime() + 8 * DAY) });
    expect(pruneNewsletter(env, later)).toMatchObject({ state: "ok", deleted: 1, pending: 0, confirmed: 0 });
  });

  it("an unreadable file answers unavailable with a fault name", () => {
    openNewsletterWriter(env).pragma("user_version = 9");
    closeNewsletterDbs();
    clearReadOnlyHandles();
    expect(subscriberCounts(env, deps())).toMatchObject({ state: "unavailable" });
  });
});

describe("no address leaves the operations", () => {
  it("no returned field and no captured log line contains the probe address", async () => {
    const results: unknown[] = [];
    const s = await signup(env, { address: LEAK }, deps());
    results.push(s, s.send ? await s.send() : null);
    results.push(await signup(env, { address: LEAK }, deps()));
    const l = links(sink.sources[0]!);
    results.push(confirmSubscription(env, l.confirm, deps()), subscriberCounts(env, deps()), pruneNewsletter(env, deps()));
    results.push(removeSubscriber(env, LEAK, deps()), removeSubscriber(env, LEAK, deps()), unsubscribeSubscription(env, l.unsubscribe, deps()));
    results.push(await signup({ ...env, SMTP_HOST: undefined }, { address: LEAK }, deps()));
    expect(JSON.stringify(results)).not.toContain(LEAK);
    expect(logged.join("\n")).not.toContain(LEAK);
    expect(results.length).toBeGreaterThan(5);
  });
});
