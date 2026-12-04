import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUBSCRIBER_CAP, closeNewsletterDbs, newsletterDbPath } from "../db/newsletter";
import { clearReadOnlyHandles } from "../db/read-only";
import type { MailTransport } from "../mail/smtp";
import { resetPortalLog } from "../portal/log";
import { resetPublicFormWindows } from "../portal/public-form";
import { handleDoor, handleSubscribe, unsubscribeGet, type DoorDeps } from "./door";
import { confirmSubscription, subscriberCounts, unsubscribeSubscription } from "./operations";

const T0 = new Date("2026-11-29T10:00:00.000Z");
const DAY = 86_400_000;
const PUBLIC = "https://portal.invalid";
const LEAK = "leak-probe@example.org";

let root: string;
let env: Record<string, string | undefined>;
let sent: Array<{ to: string; text: string }>;
let tasks: Array<() => Promise<void>>;
let logged: string[];
let sendMail: ReturnType<typeof vi.fn>;
let transport: MailTransport;
let clock: number;

const deps = (extra: Partial<DoorDeps> = {}): DoorDeps => ({
  env,
  now: () => new Date(clock),
  schedule: (t) => void tasks.push(t),
  transport,
  ...extra,
});
const runTasks = async () => {
  while (tasks.length > 0) await tasks.shift()!();
};
const json = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://127.0.0.1:3100/api/newsletter/subscribe", {
    method: "POST",
    headers: { "content-type": "application/json", origin: PUBLIC, ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const form = (path: string, fields: Record<string, string>, headers: Record<string, string> = {}) =>
  new Request(`http://127.0.0.1:3100${path}`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
    body: new URLSearchParams(fields).toString(),
  });
const ok = (email: string, extra: Record<string, unknown> = {}) => ({ email, consent: true, website: "", ...extra });
const tokensOf = (text: string) => ({
  confirm: /\/newsletter\/confirm\?token=([\w-]+)/.exec(text)![1]!,
  unsubscribe: /\/newsletter\/unsubscribe\?token=([\w-]+)/.exec(text)![1]!,
});
async function subscribe(email: string, extra: Record<string, unknown> = {}, d: Partial<DoorDeps> = {}) {
  const res = await handleSubscribe(json(ok(email, extra)), deps(d));
  await runTasks();
  return res;
}
const lastMail = () => sent[sent.length - 1]!;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "newsletter-door-"));
  env = {
    AI_DIGEST_ROOT: root,
    PORTAL_PUBLIC_URL: PUBLIC,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "2525",
    SMTP_USER: "zzuser-7731",
    SMTP_PASS: "zzpass-Q9x2k",
    MAIL_FROM: "zzfrom@sender.invalid",
  };
  sent = [];
  tasks = [];
  logged = [];
  clock = T0.getTime();
  sendMail = vi.fn(async (m: { to: string; text: string }) => void sent.push({ to: m.to, text: m.text }));
  transport = { sendMail } as unknown as MailTransport;
  resetPublicFormWindows();
  resetPortalLog();
  for (const m of ["log", "error", "warn", "info"] as const)
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logged.push(a.map(String).join(" ")));
});
afterEach(() => {
  closeNewsletterDbs();
  clearReadOnlyHandles();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("POST subscribe", () => {
  it("answers 202 {} for a new address and mails it after the answer", async () => {
    const res = await handleSubscribe(json(ok("zzsub-1@reader.invalid")), deps());
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("{}");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(sent).toHaveLength(0);
    await runTasks();
    expect(sent).toHaveLength(1);
    expect(lastMail().to).toBe("zzsub-1@reader.invalid");
    expect(logged).toContain("portal: newsletter_signup=accepted");
  });

  it("answers the same status, body and headers for a new, a pending, a quiet and a confirmed address", async () => {
    const a = await subscribe("zzsub-a@reader.invalid"); // new
    const aBody = await a.text();
    const b = await subscribe("zzsub-a@reader.invalid"); // pending inside 24 h: quiet
    expect(sent).toHaveLength(1);
    const c = await subscribe("zzsub-c@reader.invalid");
    confirmSubscription(env, tokensOf(lastMail().text).confirm, { now: () => new Date(clock) });
    clock += 25 * 3_600_000;
    const confirmed = await subscribe("zzsub-c@reader.invalid"); // confirmed: quiet
    expect(sent).toHaveLength(2);
    for (const r of [a, b, c, confirmed]) {
      expect(r.status).toBe(202);
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect([...r.headers.keys()].sort()).toEqual([...a.headers.keys()].sort());
    }
    expect(aBody).toBe("{}");
    expect(await b.text()).toBe(aBody);
    expect(await confirmed.text()).toBe(aBody);
  });

  it("415 for another content type, 413 past 1 KiB, 400 for bad JSON, bad shape, no consent and a bad address", async () => {
    expect((await handleSubscribe(json("x", { "content-type": "text/plain" }), deps())).status).toBe(415);
    expect((await handleSubscribe(json(ok("a@b.invalid", { pad: "x".repeat(1100) })), deps())).status).toBe(413);
    expect((await handleSubscribe(json("{not json"), deps())).status).toBe(400);
    expect((await handleSubscribe(json("[1]"), deps())).status).toBe(400);
    expect((await handleSubscribe(json({ email: 5, consent: true }), deps())).status).toBe(400);
    expect((await handleSubscribe(json({ email: "zzsub-1@reader.invalid", consent: false }), deps())).status).toBe(400);
    expect((await handleSubscribe(json({ email: "zzsub-1@reader.invalid" }), deps())).status).toBe(400);
    expect((await handleSubscribe(json(ok("not-an-address")), deps())).status).toBe(400);
    expect((await handleSubscribe(json(ok("a@b.invalid, c@d.invalid")), deps())).status).toBe(400);
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
    expect(logged.some((l) => /newsletter_signup=refused reason=bad_type/.test(l))).toBe(true);
    expect(logged.some((l) => /reason=too_large/.test(l))).toBe(true);
    expect(logged.some((l) => /reason=consent/.test(l))).toBe(true);
    expect(logged.some((l) => /reason=invalid/.test(l))).toBe(true);
  });

  it("403 for a foreign, a missing and a null Origin (the sign-up is a same-origin fetch)", async () => {
    for (const origin of ["https://evil.invalid", "null"]) {
      expect((await handleSubscribe(json(ok("zzsub-1@reader.invalid"), { origin }), deps())).status).toBe(403);
    }
    const bare = new Request("http://127.0.0.1:3100/api/newsletter/subscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(ok("zzsub-1@reader.invalid")),
    });
    expect((await handleSubscribe(bare, deps())).status).toBe(403);
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
    expect(logged.filter((l) => l.startsWith("portal: newsletter_signup=refused reason=origin"))).toEqual([
      "portal: newsletter_signup=refused reason=origin cause=mismatch",
      "portal: newsletter_signup=refused reason=origin cause=null",
      "portal: newsletter_signup=refused reason=origin cause=absent",
    ]);
    expect(logged.join("\n")).not.toContain("evil.invalid");
  });

  it.each([
    ["a foreign origin", "https://evil.invalid"],
    ["the literal null", "null"],
    ["an absent origin", ""],
    ["the own origin", PUBLIC],
  ])("a filled honeypot with %s answers 202 as a bot, never as an origin refusal", async (_n, origin) => {
    const req = json(ok("zzsub-1@reader.invalid", { website: "bot.invalid" }), { origin });
    if (origin === "") req.headers.delete("origin");
    const res = await handleSubscribe(req, deps());
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("{}");
    await runTasks();
    expect(sent).toHaveLength(0);
    expect(logged.filter((l) => l.startsWith("portal: newsletter_signup="))).toEqual(["portal: newsletter_signup=refused reason=bot"]);
  });

  it("missing configuration beats a filled honeypot (config first)", async () => {
    const res = await handleSubscribe(
      json(ok("zzsub-1@reader.invalid", { website: "bot.invalid" }), { origin: "https://evil.invalid" }),
      deps({ env: { ...env, SMTP_HOST: undefined } }),
    );
    expect(res.status).toBe(503);
    expect(logged).toContain("portal: newsletter_signup=unavailable reason=config");
  });

  it("a filled honeypot answers 202, stores nothing and mails nothing", async () => {
    const res = await handleSubscribe(json(ok("zzsub-1@reader.invalid", { website: "bot.invalid" })), deps());
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("{}");
    await runTasks();
    expect(sent).toHaveLength(0);
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
    expect(logged).toContain("portal: newsletter_signup=refused reason=bot");
  });

  it("429 when the process window is spent, counted per 10 minutes", async () => {
    for (let i = 0; i < 10; i++) expect((await subscribe(`zzsub-${i}@reader.invalid`)).status).toBe(202);
    const res = await subscribe("zzsub-x@reader.invalid");
    expect(res.status).toBe(429);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(logged.some((l) => /newsletter_signup=capped reason=window/.test(l))).toBe(true);
    clock += 11 * 60_000;
    expect((await subscribe("zzsub-y@reader.invalid")).status).toBe(202);
  });

  it("429 when the global 24 h cap is spent", async () => {
    for (let i = 0; i < 20; i++) {
      expect((await subscribe(`zzsub-${i}@reader.invalid`)).status).toBe(202);
      clock += 11 * 60_000;
    }
    expect((await subscribe("zzsub-late@reader.invalid")).status).toBe(429);
    expect(logged.some((l) => /newsletter_signup=capped reason=global/.test(l))).toBe(true);
  });

  it("503 for a missing transport or public URL, the same for a new and a confirmed address, with no store opened (F2)", async () => {
    await subscribe("zzsub-ok@reader.invalid");
    confirmSubscription(env, tokensOf(lastMail().text).confirm, { now: () => new Date(clock) });
    closeNewsletterDbs();
    const before = readFileSync(newsletterDbPath(env)!).length;
    const sentBefore = sent.length;
    for (const broken of [{ SMTP_HOST: undefined }, { PORTAL_PUBLIC_URL: undefined }, { SMTP_PASS: "" }]) {
      const bad = { ...env, ...broken };
      for (const who of ["zzsub-ok@reader.invalid", "zzsub-new@reader.invalid"]) {
        const res = await handleSubscribe(json(ok(who)), deps({ env: bad }));
        expect(res.status).toBe(503);
        expect(res.headers.get("cache-control")).toBe("private, no-store");
      }
    }
    await runTasks();
    expect(sent).toHaveLength(sentBefore);
    closeNewsletterDbs();
    expect(readFileSync(newsletterDbPath(env)!).length).toBe(before);
    expect(logged.some((l) => /newsletter_signup=unavailable reason=config/.test(l))).toBe(true);
  });

  it("503 for a store fault, and the fault is logged as a name and a code only", async () => {
    const file = join(root, "afile");
    writeFileSync(file, "x");
    const res = await handleSubscribe(json(ok(LEAK)), deps({ env: { ...env, AI_DIGEST_ROOT: file } }));
    expect(res.status).toBe(503);
    expect(logged.some((l) => /^portal: newsletter_signup=unavailable reason=store$/.test(l))).toBe(true);
    expect(logged.some((l) => /^portal: newsletter_db=error \| \w+/.test(l))).toBe(true);
  });

  it("a mail the SMTP server refuses for the recipient is `rejected`, a transport fault is `failed`", async () => {
    sendMail.mockRejectedValueOnce(Object.assign(new Error("550 no such user leak-probe@example.org"), { responseCode: 550, command: "RCPT TO", code: "EENVELOPE" }));
    expect((await subscribe("zzsub-1@reader.invalid")).status).toBe(202);
    sendMail.mockRejectedValueOnce(Object.assign(new Error("535 bad creds"), { responseCode: 535, command: "AUTH PLAIN", code: "EAUTH" }));
    expect((await subscribe("zzsub-2@reader.invalid")).status).toBe(202);
    sendMail.mockRejectedValueOnce(new Error("socket hang up"));
    expect((await subscribe("zzsub-3@reader.invalid")).status).toBe(202);
    expect(logged).toContain("portal: newsletter_signup=rejected smtp=550");
    expect(logged).toContain("portal: newsletter_signup=failed smtp=535 stage=auth | Error EAUTH");
    expect(logged).toContain("portal: newsletter_signup=failed stage=other | Error");
    expect(logged.join("\n")).not.toMatch(/no such user|socket hang up|bad creds/);
  });

  it("a sender refusal (MAIL FROM 550) is a counted `failed stage=mail`, never `rejected` (OB-383)", async () => {
    sendMail.mockRejectedValueOnce(Object.assign(new Error("550 sender"), { responseCode: 550, command: "MAIL FROM", code: "EENVELOPE" }));
    await subscribe("zzsub-1@reader.invalid");
    expect(logged).toContain("portal: newsletter_signup=failed smtp=550 stage=mail | Error EENVELOPE");
    expect(logged.some((l) => l.includes("newsletter_signup=rejected"))).toBe(false);
  });

  it("answers 202 for a confirmed address exactly as for a new one (never 400)", async () => {
    await subscribe("zzsub-1@reader.invalid");
    confirmSubscription(env, tokensOf(lastMail().text).confirm, { now: () => new Date(clock) });
    clock += 2 * DAY;
    expect((await subscribe("zzsub-1@reader.invalid")).status).toBe(202);
  });
});

describe("POST confirm and unsubscribe", () => {
  const post = (kind: "confirm" | "unsubscribe", token: string, headers: Record<string, string> = {}) =>
    handleDoor(kind, form(`/api/newsletter/${kind}`, { token }, headers), deps());

  it("confirm answers 303 with a relative Location and the ok state", async () => {
    await subscribe("zzsub-1@reader.invalid");
    const res = await post("confirm", tokensOf(lastMail().text).confirm);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/newsletter/confirm?state=ok");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(subscriberCounts(env, { now: () => new Date(clock) }).confirmed).toBe(1);
    expect(logged).toContain("portal: newsletter_confirm=ok");
  });

  it("unknown, malformed and expired tokens all show `invalid`, the journal keeps the detail", async () => {
    await subscribe("zzsub-1@reader.invalid");
    const t = tokensOf(lastMail().text).confirm;
    const unknown = await post("confirm", "nope");
    const empty = await handleDoor("confirm", form("/api/newsletter/confirm", {}), deps());
    clock += 8 * DAY;
    const expired = await post("confirm", t);
    for (const r of [unknown, empty, expired]) {
      expect(r.status).toBe(303);
      expect(r.headers.get("location")).toBe("/newsletter/confirm?state=invalid");
    }
    expect(logged).toContain("portal: newsletter_confirm=unknown");
    expect(logged).toContain("portal: newsletter_confirm=expired");
  });

  it("a store with SUBSCRIBER_CAP confirmed shows `full`", async () => {
    for (let i = 0; i < SUBSCRIBER_CAP; i++) {
      await subscribe(`zzsub-${i}@reader.invalid`);
      confirmSubscription(env, tokensOf(lastMail().text).confirm, { now: () => new Date(clock) });
      clock += 25 * 3_600_000;
      resetPublicFormWindows();
    }
    await subscribe("zzsub-extra@reader.invalid");
    const res = await post("confirm", tokensOf(lastMail().text).confirm);
    expect(res.headers.get("location")).toBe("/newsletter/confirm?state=full");
  });

  it("unsubscribe answers done for a known and an unknown token alike, and removes the row", async () => {
    await subscribe("zzsub-1@reader.invalid");
    const t = tokensOf(lastMail().text);
    await post("confirm", t.confirm);
    const known = await post("unsubscribe", t.unsubscribe);
    const unknown = await post("unsubscribe", "nope");
    for (const r of [known, unknown]) {
      expect(r.status).toBe(303);
      expect(r.headers.get("location")).toBe("/newsletter/unsubscribe?state=done");
    }
    expect(subscriberCounts(env, { now: () => new Date(clock) }).confirmed).toBe(0);
    expect(logged).toContain("portal: newsletter_unsubscribe=ok via=page");
    expect(logged).toContain("portal: newsletter_unsubscribe=unknown via=page");
  });

  it("a store fault is the error state", async () => {
    const ops = { confirmSubscription: () => "failed" as const, unsubscribeSubscription: () => "busy" as const };
    const c = await handleDoor("confirm", form("/api/newsletter/confirm", { token: "t" }), deps({ ops }));
    const u = await handleDoor("unsubscribe", form("/api/newsletter/unsubscribe", { token: "t" }), deps({ ops }));
    expect(c.headers.get("location")).toBe("/newsletter/confirm?state=error");
    expect(u.headers.get("location")).toBe("/newsletter/unsubscribe?state=error");
    expect(logged).toContain("portal: newsletter_confirm=failed");
    expect(logged).toContain("portal: newsletter_unsubscribe=busy via=page");
    expect(logged.some((l) => l.startsWith("portal: newsletter_unsubscribe=failed"))).toBe(false);
  });

  it("a real store fault on unsubscribe and confirm logs newsletter_db=error with the name and code, then =failed (OB-345)", async () => {
    const broken = deps({ ops: { unsubscribeSubscription: (e, t, d) => unsubscribeSubscription(e, t, { ...d, openWriter: () => { throw new Error("boom"); } }), confirmSubscription: (e, t, d) => confirmSubscription(e, t, { ...d, openWriter: () => { throw new Error("boom"); } }) } });
    const u = await handleDoor("unsubscribe", form("/api/newsletter/unsubscribe", { token: "t" }), broken);
    const c = await handleDoor("confirm", form("/api/newsletter/confirm", { token: "t" }), broken);
    expect(u.headers.get("location")).toBe("/newsletter/unsubscribe?state=error");
    expect(c.headers.get("location")).toBe("/newsletter/confirm?state=error");
    expect(logged.filter((l) => /^portal: newsletter_db=error \| Error$/.test(l))).toHaveLength(1); // the second identical line is the dedup's ` suppressed=` repeat, which the wrapper counts
    expect(logged).toContain("portal: newsletter_unsubscribe=failed via=page");
    expect(logged).toContain("portal: newsletter_confirm=failed");
  });

  it("a busy store logs newsletter_db=busy and =busy, not error or failed", async () => {
    const busy = () => { throw Object.assign(new Error("b"), { code: "SQLITE_BUSY" }); };
    const r = await handleDoor("unsubscribe", form("/api/newsletter/unsubscribe", { token: "t" }), deps({ ops: { unsubscribeSubscription: (e, t, d) => unsubscribeSubscription(e, t, { ...d, openWriter: busy }) } }));
    expect(r.headers.get("location")).toBe("/newsletter/unsubscribe?state=error");
    expect(logged).toContain("portal: newsletter_db=busy");
    expect(logged).toContain("portal: newsletter_unsubscribe=busy via=page");
    expect(logged.some((l) => l.startsWith("portal: newsletter_db=error"))).toBe(false);
  });

  it("no root is failed reason=no_root (page error); an absent file is unknown reason=no_store (page done / invalid)", async () => {
    // The door's own config check refuses an unset root first, so the operation's reason is fed through the seam.
    const noRoot = { unsubscribeSubscription: (_e: unknown, _t: unknown, d?: { onReason?: (r: "no_root") => void }) => (d?.onReason?.("no_root"), "failed" as const) };
    const u = await handleDoor("unsubscribe", form("/api/newsletter/unsubscribe", { token: "t" }), deps({ ops: noRoot }));
    expect(u.headers.get("location")).toBe("/newsletter/unsubscribe?state=error");
    expect(logged).toContain("portal: newsletter_unsubscribe=failed reason=no_root via=page");
    const d = await handleDoor("unsubscribe", form("/api/newsletter/unsubscribe", { token: "t" }), deps());
    expect(d.headers.get("location")).toBe("/newsletter/unsubscribe?state=done");
    expect(logged).toContain("portal: newsletter_unsubscribe=unknown reason=no_store via=page");
    const c = await handleDoor("confirm", form("/api/newsletter/confirm", { token: "t" }), deps());
    expect(c.headers.get("location")).toBe("/newsletter/confirm?state=invalid");
    expect(logged).toContain("portal: newsletter_confirm=unknown reason=no_store");
  });

  it("Origin: a foreign one is refused, a missing one and the literal null are accepted (F1)", async () => {
    await subscribe("zzsub-1@reader.invalid");
    const t = tokensOf(lastMail().text).confirm;
    const foreign = await post("confirm", t, { origin: "https://evil.invalid" });
    expect(foreign.status).toBe(403);
    expect(foreign.headers.get("location")).toBeNull();
    expect(foreign.headers.get("cache-control")).toBe("private, no-store");
    expect(subscriberCounts(env, { now: () => new Date(clock) }).confirmed).toBe(0);
    expect((await post("confirm", "other", { origin: "null" })).status).toBe(303);
    expect((await post("confirm", t, { origin: PUBLIC })).headers.get("location")).toBe("/newsletter/confirm?state=ok");
    await subscribe("zzsub-2@reader.invalid");
    expect((await post("confirm", tokensOf(lastMail().text).confirm)).headers.get("location")).toBe("/newsletter/confirm?state=ok");
  });

  it.each(["confirm", "unsubscribe"] as const)("a foreign Origin on %s logs the cause word the daily counter reads", async (kind) => {
    const res = await post(kind, "tok", { origin: "https://evil.invalid" });
    expect(res.status).toBe(403);
    expect(logged.filter((l) => l.includes(`newsletter_${kind}=refused`))).toEqual([
      `portal: newsletter_${kind}=refused reason=origin cause=mismatch${kind === "unsubscribe" ? " via=page" : ""}`,
    ]);
    expect(logged.join("\n")).not.toContain("evil.invalid");
  });

  it("415 for another content type, 413 past 1 KiB, 429 past the door window, 303 error for a missing config", async () => {
    const wrong = new Request("http://x/api/newsletter/confirm", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect((await handleDoor("confirm", wrong, deps())).status).toBe(415);
    const big = form("/api/newsletter/confirm", { token: "x".repeat(1100) });
    expect((await handleDoor("confirm", big, deps())).status).toBe(413);
    const cfg = await handleDoor("unsubscribe", form("/api/newsletter/unsubscribe", { token: "t" }), deps({ env: { ...env, PORTAL_PUBLIC_URL: undefined } }));
    expect(cfg.status).toBe(303);
    expect(cfg.headers.get("location")).toBe("/newsletter/unsubscribe?state=error");
    resetPublicFormWindows();
    for (let i = 0; i < 60; i++) await post("confirm", "nope");
    const capped = await post("confirm", "nope");
    expect(capped.status).toBe(429);
    expect(capped.headers.get("cache-control")).toBe("private, no-store");
  });

  it("a junk-token flood never blocks a valid link: only unknown or expired tokens count (impl-review)", async () => {
    await subscribe("zzsub-flood@reader.invalid");
    const t = tokensOf(lastMail().text);
    resetPublicFormWindows();
    for (let i = 0; i < 70; i++) await post("unsubscribe", `junk-${i}`);
    expect((await post("unsubscribe", "junk-more")).status).toBe(429);
    expect((await post("confirm", t.confirm)).headers.get("location")).toBe("/newsletter/confirm?state=ok");
    const out = await post("unsubscribe", t.unsubscribe);
    expect(out.status).toBe(303);
    expect(out.headers.get("location")).toBe("/newsletter/unsubscribe?state=done");
    expect(subscriberCounts(env, { now: () => new Date(clock) }).confirmed).toBe(0);
  });

  it("never builds a Location from the request URL", async () => {
    const res = await post("confirm", "nope");
    const loc = res.headers.get("location")!;
    expect(loc.startsWith("/")).toBe(true);
    expect(loc).not.toMatch(/127\.0\.0\.1|https?:/);
  });
});

describe("no address in any journal word or answer", () => {
  it("every path driven with one probe address leaves no trace in the lines or the bodies", async () => {
    const bodies: string[] = [];
    const collect = async (r: Response) => void bodies.push(await r.clone().text(), JSON.stringify([...r.headers]));
    await collect(await subscribe(LEAK));
    const t = tokensOf(lastMail().text);
    await collect(await subscribe(LEAK));
    await collect(await subscribe(LEAK, { website: "x" }));
    await collect(await handleSubscribe(json(ok(LEAK), { origin: "https://evil.invalid" }), deps()));
    await collect(await handleSubscribe(json({ email: LEAK, consent: false }), deps()));
    await collect(await handleSubscribe(json("{" + LEAK), deps()));
    await collect(await handleSubscribe(json(ok(LEAK, { pad: "x".repeat(1100) })), deps()));
    sendMail.mockRejectedValueOnce(Object.assign(new Error(`550 ${LEAK}`), { responseCode: 550 }));
    resetPublicFormWindows();
    await collect(await subscribe("leak-probe+2@example.org"));
    await collect(await handleSubscribe(json(ok(LEAK)), deps({ env: { ...env, SMTP_HOST: undefined } })));
    await collect(await handleSubscribe(json(ok(LEAK)), deps({ env: { ...env, AI_DIGEST_ROOT: join(root, "nope", "x") } })));
    await collect(await handleDoor("confirm", form("/api/newsletter/confirm", { token: t.confirm }), deps()));
    await collect(await handleDoor("unsubscribe", form("/api/newsletter/unsubscribe", { token: t.unsubscribe }), deps()));
    await collect(await handleDoor("confirm", form("/api/newsletter/confirm", { token: LEAK }), deps()));
    const all = [...logged, ...bodies].join("\n");
    for (const part of ["leak-probe", "example.org", "example", "leak"]) expect(all).not.toContain(part);
    expect(logged.length).toBeGreaterThan(5);
  });

  it("the source carries no address or email interpolation in a portalLog call", () => {
    const src = readFileSync(join(__dirname, "door.ts"), "utf8");
    const calls = [...src.matchAll(/portalLog\([^;]*\);/g)].map((m) => m[0]);
    expect(calls.length).toBeGreaterThanOrEqual(3);
    expect(src).not.toMatch(/console\./);
    for (const c of calls) expect(c).not.toMatch(/address|email|\.to\b|token|body/i);
  });
});

describe("one-click unsubscribe (RFC 8058) and the GET redirect", () => {
  const ONE_CLICK = "List-Unsubscribe=One-Click";
  const oneClick = (token: string, headers: Record<string, string> = {}, body = ONE_CLICK) =>
    new Request(`http://127.0.0.1:3100/api/newsletter/unsubscribe?token=${token}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
      body,
    });
  const multipart = (token: string | null, fields: Record<string, string>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.set(k, v);
    const res = new Response(fd);
    return res.text().then(
      (body) =>
        new Request(`http://127.0.0.1:3100/api/newsletter/unsubscribe${token === null ? "" : `?token=${token}`}`, {
          method: "POST",
          headers: { "content-type": res.headers.get("content-type")! },
          body,
        }),
    );
  };
  const confirmed = async () => {
    await subscribe("zzsub-1@reader.invalid");
    const t = tokensOf(lastMail().text);
    await handleDoor("confirm", form("/api/newsletter/confirm", { token: t.confirm }), deps());
    return t.unsubscribe;
  };
  const count = () => subscriberCounts(env, { now: () => new Date(clock) }).confirmed;

  it("urlencoded one-click with a valid query token: 200 empty, no-store, the row gone, one =ok line", async () => {
    const token = await confirmed();
    expect(count()).toBe(1);
    const res = await handleDoor("unsubscribe", oneClick(token), deps());
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("");
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
    expect(count()).toBe(0);
    expect(logged.filter((l) => l === "portal: newsletter_unsubscribe=ok via=one_click")).toHaveLength(1);
  });

  it("multipart one-click behaves the same", async () => {
    const token = await confirmed();
    const res = await handleDoor("unsubscribe", await multipart(token, { "List-Unsubscribe": "One-Click" }), deps());
    expect(res.status).toBe(200);
    expect(count()).toBe(0);
    expect(logged).toContain("portal: newsletter_unsubscribe=ok via=one_click");
  });

  it("an unknown token is 200 as well, journaled as =unknown", async () => {
    const res = await handleDoor("unsubscribe", oneClick("nope"), deps());
    expect(res.status).toBe(200);
    expect(logged.some((l) => l.startsWith("portal: newsletter_unsubscribe=unknown") && l.endsWith(" via=one_click"))).toBe(true);
  });

  it("a body token with the one-click field but no query token keeps the form branch (303)", async () => {
    const token = await confirmed();
    const res = await handleDoor(
      "unsubscribe",
      form("/api/newsletter/unsubscribe", { token, "List-Unsubscribe": "One-Click" }),
      deps(),
    );
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/newsletter/unsubscribe?state=done");
    expect(count()).toBe(0);
  });

  it("the one-click token comes from the query, never from the body", async () => {
    const token = await confirmed();
    const res = await handleDoor("unsubscribe", oneClick("nope", {}, `${ONE_CLICK}&token=${token}`), deps());
    expect(res.status).toBe(200);
    expect(count()).toBe(1);
  });

  it("a foreign Origin is 403 as before; a window overflow of junk tokens is 429", async () => {
    const token = await confirmed();
    expect((await handleDoor("unsubscribe", oneClick(token, { origin: "https://evil.invalid" }), deps())).status).toBe(403);
    expect(count()).toBe(1);
    for (let i = 0; i < 60; i++) await handleDoor("unsubscribe", oneClick(`junk-${i}`), deps());
    expect((await handleDoor("unsubscribe", oneClick("junk-more"), deps())).status).toBe(429);
    expect((await handleDoor("unsubscribe", oneClick(token), deps())).status).toBe(200);
    expect(count()).toBe(0);
  });

  it("multipart without the one-click field is 415", async () => {
    const res = await handleDoor("unsubscribe", await multipart("t", { token: "t" }), deps());
    expect(res.status).toBe(415);
  });

  it("confirm never takes the one-click branch", async () => {
    await subscribe("zzsub-1@reader.invalid");
    const t = tokensOf(lastMail().text);
    const req = new Request(`http://127.0.0.1:3100/api/newsletter/confirm?token=${t.confirm}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: ONE_CLICK,
    });
    const res = await handleDoor("confirm", req, deps());
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/newsletter/confirm?state=invalid");
    expect(count()).toBe(0);
  });

  it("GET helper: relative 303 with the re-encoded token, no-store, no-referrer, no store, no journal", () => {
    const res = unsubscribeGet(new Request("http://127.0.0.1:3100/api/newsletter/unsubscribe?token=a%20b%26c"));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/newsletter/unsubscribe?token=a%20b%26c");
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(unsubscribeGet(new Request("http://127.0.0.1:3100/api/newsletter/unsubscribe")).headers.get("location")).toBe(
      "/newsletter/unsubscribe",
    );
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
    expect(logged).toEqual([]);
  });
});

describe("one-click answers and the via= word (OB-420)", () => {
  const oneClick = (token: string) =>
    new Request(`http://127.0.0.1:3100/api/newsletter/unsubscribe?token=${token}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    });
  const opsFor = (result: "ok" | "unknown" | "expired" | "full" | "busy" | "failed", reason?: string) => ({
    unsubscribeSubscription: (_e: unknown, _t: unknown, d?: { onReason?: (r: never) => void }) => (reason && d?.onReason?.(reason as never), result),
  });

  it.each(["busy", "failed"] as const)("one-click with the store %s is 503, no-store, and the journal says via=one_click", async (result) => {
    const res = await handleDoor("unsubscribe", oneClick("t"), deps({ ops: opsFor(result) }));
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toMatch(/no-store/);
    expect(logged).toContain(`portal: newsletter_unsubscribe=${result} via=one_click`);
  });

  it.each(["ok", "unknown", "expired", "full"] as const)("one-click with the result %s is 200 with via=one_click", async (result) => {
    const res = await handleDoor("unsubscribe", oneClick("t"), deps({ ops: opsFor(result) }));
    expect(res.status).toBe(200);
    expect(logged).toContain(`portal: newsletter_unsubscribe=${result} via=one_click`);
  });

  it("the form branch stays 303 for busy and failed, with via=page", async () => {
    const res = await handleDoor("unsubscribe", form("/api/newsletter/unsubscribe", { token: "t" }), deps({ ops: opsFor("busy") }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/newsletter/unsubscribe?state=error");
    expect(logged).toContain("portal: newsletter_unsubscribe=busy via=page");
  });

  it("a reason= stays before via=; confirm lines carry no via=", async () => {
    await handleDoor("unsubscribe", oneClick("t"), deps({ ops: opsFor("failed", "no_root") }));
    expect(logged).toContain("portal: newsletter_unsubscribe=failed reason=no_root via=one_click");
    await handleDoor("confirm", form("/api/newsletter/confirm", { token: "t" }), deps({ ops: { confirmSubscription: () => "failed" as const } }));
    expect(logged).toContain("portal: newsletter_confirm=failed");
    expect(logged.some((l) => l.startsWith("portal: newsletter_confirm") && l.includes("via="))).toBe(false);
  });

  it("every refusal of an unsubscribe POST ends with via= decided by the query token (OB-429)", async () => {
    const post = (url: string, type: string, body: string, headers: Record<string, string> = {}) =>
      new Request(url, { method: "POST", headers: { "content-type": type, ...headers }, body });
    const U = "http://127.0.0.1:3100/api/newsletter/unsubscribe";
    const FORM = "application/x-www-form-urlencoded";
    for (const [query, via] of [["?token=t", "one_click"], ["", "page"]] as const) {
      logged.length = 0;
      await handleDoor("unsubscribe", post(U + query, "text/plain", "x"), deps());
      await handleDoor("unsubscribe", post(U + query, FORM, "x".repeat(5000)), deps());
      await handleDoor("unsubscribe", post(U + query, FORM, "List-Unsubscribe=One-Click"), deps({ env: {} as NodeJS.ProcessEnv }));
      await handleDoor("unsubscribe", post(U + query, FORM, "List-Unsubscribe=One-Click", { origin: "https://evil.invalid" }), deps());
      expect(logged.filter((l) => l.startsWith("portal: newsletter_unsubscribe=refused"))).toEqual([
        `portal: newsletter_unsubscribe=refused reason=bad_type via=${via}`,
        `portal: newsletter_unsubscribe=refused reason=too_large via=${via}`,
        `portal: newsletter_unsubscribe=refused reason=config via=${via}`,
        `portal: newsletter_unsubscribe=refused reason=origin cause=mismatch via=${via}`,
      ]);
    }
  });

  it("a refused window carries via= too, and confirm refusals never do", async () => {
    const ops = { unsubscribeSubscription: () => "unknown" as const, confirmSubscription: () => "unknown" as const };
    for (let i = 0; i < 70; i++) await handleDoor("unsubscribe", oneClick("t"), deps({ ops }));
    expect(logged).toContain("portal: newsletter_unsubscribe=refused reason=window via=one_click");
    logged.length = 0;
    await handleDoor("confirm", form("/api/newsletter/confirm", { token: "t" }, { origin: "https://evil.invalid" }), deps());
    expect(logged).toEqual(["portal: newsletter_confirm=refused reason=origin cause=mismatch"]);
  });

  it("a query token without the One-Click field is named, answered as before, and counted via=one_click", async () => {
    const noField = new Request("http://127.0.0.1:3100/api/newsletter/unsubscribe?token=t", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "token=t",
    });
    const res = await handleDoor("unsubscribe", noField, deps({ ops: opsFor("ok") }));
    expect(res.status).toBe(303);
    expect(logged).toContain("portal: newsletter_unsubscribe=ok reason=no_one_click_field via=one_click");
  });

  it("a store reason and the missing field share one reason= word", async () => {
    const noField = new Request("http://127.0.0.1:3100/api/newsletter/unsubscribe?token=t", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "token=t",
    });
    const ops = { unsubscribeSubscription: (_e: unknown, _t: string, o: { onReason?: (r: string) => void }) => (o.onReason?.("no_store"), "unknown" as const) };
    await handleDoor("unsubscribe", noField, deps({ ops: ops as never }));
    expect(logged).toContain("portal: newsletter_unsubscribe=unknown reason=no_store+no_one_click_field via=one_click");
  });

});

