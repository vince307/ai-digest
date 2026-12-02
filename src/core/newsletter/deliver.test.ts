import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeEditionsDbs, createEditionStore, openEditionsWriter } from "../db/editions";
import { closeNewsletterDbs, confirm, openNewsletterWriter, recordSignup, unsubscribe } from "../db/newsletter";
import { closeNewsletterSendsDbs, newsletterSendsDbPath, openNewsletterSendsWriter } from "../db/newsletter-sends";
import { clearReadOnlyHandles } from "../db/read-only";
import type { MailTransport } from "../mail/smtp";
import { deliverEdition, LIST_DEADLINE_MS, LIST_PAUSE_MS, type DeliverDeps } from "./deliver";
import { existsSync } from "node:fs";

const NOW = new Date("2026-12-05T08:00:00.000Z");
const HOUR = 3_600_000;
const MIN = 60_000;
const LABEL = "2026-W49-5";
const MD = "# AI Digest W49\n\n3 nowych · 2 warto obejrzeć · 1 pomiń\n\n### Film\n\nTreść.\n";
const ENV = {
  SMTP_HOST: "smtp.zz.invalid",
  SMTP_PORT: "587",
  SMTP_USER: "zzuser",
  SMTP_PASS: "zzpass",
  MAIL_FROM: "zzfrom@sender.invalid",
  PORTAL_PUBLIC_URL: "https://digest.example.test",
};
const addr = (n: string) => `zzsub-${n}@reader.invalid`;

let root: string;
let out: string[];
let err: string[];
let clock: number;
let sleeps: number[];
let created: number;
let tokens: Record<string, string>;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "deliver-"));
  out = [];
  err = [];
  clock = NOW.getTime();
  sleeps = [];
  created = 0;
  tokens = {};
});
afterEach(() => {
  closeNewsletterDbs();
  closeEditionsDbs();
  closeNewsletterSendsDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

const rootEnv = () => ({ AI_DIGEST_ROOT: root });
function subscribe(names: string[]) {
  const db = openNewsletterWriter(rootEnv());
  names.forEach((n, i) => {
    const at = new Date(NOW.getTime() - 30 * 86_400_000 + i * MIN);
    const r = recordSignup(db, addr(n), at);
    if (r.kind !== "mail") throw new Error("seed");
    confirm(db, r.confirmToken, at);
    tokens[n] = r.unsubscribeToken;
  });
}
function edition(over: { sentAgoMs?: number; sent?: boolean; label?: string } = {}) {
  const label = over.label ?? LABEL;
  const s = createEditionStore(openEditionsWriter(root));
  s.saveBuilt(label, `digest/${label}.md`, NOW);
  if (over.sent !== false) s.markSent(label, new Date(NOW.getTime() - (over.sentAgoMs ?? HOUR)));
  mkdirSync(join(root, "digest"), { recursive: true });
  writeFileSync(join(root, "digest", `${label}.md`), MD);
}

interface Sent {
  to: string | string[];
  headers?: Record<string, string>;
  subject: string;
}
type Fault = (to: string, n: number) => unknown;
function fake(fault: Fault = () => undefined, after?: (to: string, n: number) => void) {
  const sent: Sent[] = [];
  let n = 0;
  let verifyError: unknown;
  const transport: MailTransport = {
    verify: async () => {
      if (verifyError) throw verifyError;
    },
    sendMail: async (m) => {
      n++;
      const e = fault(String(m.to), n);
      if (e) throw e;
      sent.push({ to: m.to, headers: m.headers, subject: m.subject });
      after?.(String(m.to), n);
    },
  };
  return { sent, transport, failVerify: (e: unknown) => (verifyError = e) };
}
// Errors the way nodemailer builds them: the recipient address sits in both `message` and `response`.
const rcpt = (to: string, code: number) =>
  Object.assign(new Error(`Can't send mail - recipient ${to} refused: ${code}`), { code: "EENVELOPE", command: "RCPT TO", responseCode: code, response: `${code} ${to} no such user` });
const lost = (to: string) => Object.assign(new Error(`read ECONNRESET while mailing ${to}`), { code: "ESOCKET", command: "CONN", response: to });

function run(f: ReturnType<typeof fake>, over: Partial<DeliverDeps> = {}, env: Record<string, string | undefined> = ENV) {
  return deliverEdition({
    env: { ...env },
    root,
    now: () => new Date(clock),
    sleep: async (ms) => {
      sleeps.push(ms);
      clock += ms;
    },
    readFile: (p) => {
      expect(p).toBe(join(root, "digest", `${LABEL}.md`));
      return MD;
    },
    createTransport: () => {
      created++;
      return f.transport;
    },
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    ...over,
  });
}
const summary = () => out.find((l) => l.startsWith("newsletter: send edition=")) ?? "";
const all = () => [...out, ...err].join("\n");

describe("deliverEdition", () => {
  it("mails each subscriber alone, pausing 5 s between mails, and a rerun sends nothing", async () => {
    edition();
    subscribe(["a", "b", "c"]);
    const f = fake();
    expect(await run(f)).toBe(0);
    expect(f.sent.map((s) => s.to)).toEqual([addr("a"), addr("b"), addr("c")]);
    expect(sleeps).toEqual([LIST_PAUSE_MS, LIST_PAUSE_MS]);
    expect(LIST_PAUSE_MS).toBe(5000);
    expect(f.sent[0]!.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(summary()).toBe(`newsletter: send edition=${LABEL} subscribers=3 sent=3 rejected=0 uncertain=0 held=0 gone=0 left=0`);
    const g = fake();
    sleeps = [];
    out = [];
    expect(await run(g)).toBe(0);
    expect(g.sent).toHaveLength(0);
    expect(sleeps).toEqual([]);
    expect(summary()).toContain("sent=0 rejected=0 uncertain=0 held=3 gone=0 left=0");
  });

  it("a RCPT 550 is a rejected row, the next subscriber is still mailed", async () => {
    edition();
    subscribe(["a", "b", "c"]);
    const f = fake((to) => (to === addr("b") ? rcpt(to, 550) : undefined));
    expect(await run(f)).toBe(0);
    expect(f.sent.map((s) => s.to)).toEqual([addr("a"), addr("c")]);
    expect(summary()).toContain("sent=2 rejected=1 uncertain=0");
    const g = fake();
    await run(g);
    expect(g.sent).toHaveLength(0);
  });

  it("a 421 stops with stopped=throttle, forgets the row, and the rerun mails the rest", async () => {
    edition();
    subscribe(["a", "b", "c"]);
    const f = fake((to) => (to === addr("b") ? rcpt(to, 421) : undefined));
    expect(await run(f)).toBe(1);
    expect(f.sent.map((s) => s.to)).toEqual([addr("a")]);
    expect(summary()).toContain("sent=1 rejected=0 uncertain=0 held=0 gone=0 left=2 stopped=throttle smtp=421");
    const g = fake();
    expect(await run(g)).toBe(0);
    expect(g.sent.map((s) => s.to)).toEqual([addr("b"), addr("c")]);
  });

  it("a fault with no reply keeps the row uncertain, stops, and a rerun never mails that subscriber", async () => {
    edition();
    subscribe(["a", "b", "c"]);
    const f = fake((to) => (to === addr("b") ? lost(to) : undefined));
    expect(await run(f)).toBe(1);
    const first = summary();
    const g = fake();
    out = [];
    expect(await run(g)).toBe(0);
    expect(g.sent.map((s) => s.to)).toEqual([addr("c")]);
    expect(summary()).toContain("sent=1 rejected=0 uncertain=0 held=2");
    expect(first).toContain("sent=1 rejected=0 uncertain=1 held=0 gone=0 left=1 stopped=conn");
  });

  it("an unsubscribe between two mails is honoured: gone, no row, no mail", async () => {
    edition();
    subscribe(["a", "b", "c"]);
    const db = openNewsletterWriter(rootEnv());
    const f = fake(undefined, (to) => {
      if (to === addr("a")) unsubscribe(db, tokens.b!);
    });
    expect(await run(f)).toBe(0);
    expect(f.sent.map((s) => s.to)).toEqual([addr("a"), addr("c")]);
    expect(summary()).toContain("sent=2 rejected=0 uncertain=0 held=0 gone=1 left=0");
  });

  it("stops at the deadline before the next mail", async () => {
    edition();
    subscribe(["a", "b", "c", "d"]);
    const f = fake();
    const slow = async (ms: number) => {
      sleeps.push(ms);
      clock += 8 * MIN;
    };
    expect(await run(f, { sleep: slow })).toBe(1);
    expect(LIST_DEADLINE_MS).toBe(15 * MIN);
    expect(f.sent).toHaveLength(3);
    expect(summary()).toContain("sent=3 rejected=0 uncertain=0 held=0 gone=0 left=1 stopped=deadline");
  });

  it.each([
    ["no edition", () => undefined, "skipped reason=no_edition"],
    ["unsent newest", () => edition({ sent: false }), "skipped reason=no_edition"],
    ["stale 37 h", () => edition({ sentAgoMs: 37 * HOUR }), `skipped reason=stale edition=${LABEL}`],
  ])("%s: a skipped word, no transport, exit 0", async (_n, seed, word) => {
    seed();
    subscribe(["a"]);
    const f = fake();
    expect(await run(f)).toBe(0);
    expect(out).toEqual([`newsletter: send ${word}`]);
    expect(created).toBe(0);
  });

  it("an absent store and an empty list are skipped words, no transport, nothing created", async () => {
    edition();
    const f = fake();
    expect(await run(f)).toBe(0);
    expect(out).toEqual(["newsletter: send skipped reason=no_store"]);
    expect(existsSync(newsletterSendsDbPath(root))).toBe(false);
    out = [];
    openNewsletterWriter(rootEnv());
    expect(await run(f)).toBe(0);
    expect(out).toEqual(["newsletter: send skipped reason=no_subscribers"]);
    expect(created).toBe(0);
  });

  it("missing PORTAL_PUBLIC_URL with subscribers is exit 2 naming it, with none it is a skip", async () => {
    edition();
    const env: Record<string, string | undefined> = { ...ENV, PORTAL_PUBLIC_URL: undefined };
    subscribe(["a"]);
    const f = fake();
    expect(await run(f, {}, env)).toBe(2);
    expect(err).toEqual(["newsletter: send refused reason=config missing=PORTAL_PUBLIC_URL"]);
    expect(created).toBe(0);
    expect(f.sent).toHaveLength(0);
  });

  it("a failed verify stops before any row and mails nobody", async () => {
    edition();
    subscribe(["a", "b"]);
    const f = fake();
    f.failVerify(Object.assign(new Error(`535 bad login for ${addr("a")}`), { code: "EAUTH", responseCode: 535 }));
    expect(await run(f)).toBe(1);
    expect(summary()).toContain("sent=0 rejected=0 uncertain=0 held=0 gone=0 left=2 stopped=auth");
    expect(existsSync(newsletterSendsDbPath(root))).toBe(false);
  });

  it("no output line carries an address or a token, whatever the transport error says", async () => {
    edition();
    subscribe(["a", "b", "c", "d"]);
    const f = fake((to) => (to === addr("b") ? rcpt(to, 550) : to === addr("d") ? lost(to) : undefined));
    await run(f);
    const text = all();
    expect(text).not.toContain("@");
    expect(text).not.toContain("reader.invalid");
    for (const t of Object.values(tokens)) expect(text).not.toContain(t);
    const g = fake((to) => rcpt(to, 421));
    subscribe(["e"]);
    await run(g);
    expect(all()).not.toContain("@");
  });

  it("a delivery-store fault stops with stopped=store, exit 2", async () => {
    edition();
    subscribe(["a", "b"]);
    openNewsletterSendsWriter(root).exec("DROP TABLE deliveries");
    const f = fake();
    expect(await run(f)).toBe(2);
    expect(summary()).toContain("stopped=store");
    expect(f.sent).toHaveLength(0);
  });
});
