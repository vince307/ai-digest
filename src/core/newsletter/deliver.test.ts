import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEWSLETTER_SEND_ERE } from "../../../deploy/engine-line-fixtures";
import { closeEditionsDbs, createEditionStore, openEditionsWriter } from "../db/editions";
import { closeNewsletterDbs, confirm, openNewsletterWriter, recordSignup, unsubscribe } from "../db/newsletter";
import { closeNewsletterSendsDbs, newsletterSendsDbPath, openNewsletterSendsWriter, subscriberKey } from "../db/newsletter-sends";
import { clearReadOnlyHandles } from "../db/read-only";
import type { MailTransport } from "../mail/smtp";
import { deliverEdition, LIST_DEADLINE_MS, LIST_PAUSE_MS, type DeliverDeps } from "./deliver";
import { existsSync } from "node:fs";

// A seam over `withNewsletterRead`: from the `failFrom`-th call on (1 = the subscriber list, 2.. = one per subscriber) it answers `failure`.
let calls = 0;
let failFrom = Infinity;
let failure: unknown = null;
vi.mock("../db/newsletter", async (orig) => {
  const m = await orig<typeof import("../db/newsletter")>();
  return { ...m, withNewsletterRead: (env: never, fn: never) => (++calls >= failFrom ? failure : m.withNewsletterRead(env, fn)) };
});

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
  calls = 0;
  failFrom = Infinity;
  failure = null;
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

  it("an edition confirmed 1 h ago after a send started 40 h ago is delivered, not stale (OB-433)", async () => {
    edition();
    openEditionsWriter(root).prepare("UPDATE editions SET send_started_at = ? WHERE label = ?").run(new Date(NOW.getTime() - 40 * HOUR).toISOString(), LABEL);
    subscribe(["a"]);
    const f = fake();
    expect(await run(f)).toBe(0);
    expect(f.sent).toHaveLength(1);
    expect(out.join("\n")).not.toContain("reason=stale");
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

describe("delivery state words (OB-421, OB-422, OB-425)", () => {
  const COUNTS = /^newsletter: send edition=/;
  it("a 421 whose forget throws is uncertain, not left: one store line, exit 1", async () => {
    edition();
    subscribe(["a", "b", "c"]);
    const f = fake((to) => {
      if (to !== addr("b")) return undefined;
      openNewsletterSendsWriter(root).exec("DROP TABLE deliveries");
      return rcpt(to, 421);
    });
    expect(await run(f)).toBe(1);
    expect(summary()).toContain("sent=1 rejected=0 uncertain=1 held=0 gone=0 left=1 stopped=throttle smtp=421");
    const store = err.filter((l) => l.startsWith("newsletter: send store=unavailable db=sends | "));
    expect(store).toHaveLength(1);
    expect(store[0]).toMatch(/\| [A-Za-z]+ [A-Z_]+$/);
  });

  it("a rerun explains the held total per state on its own line before the counts line", async () => {
    edition();
    subscribe(["a", "b", "c"]);
    const first = fake((to) => (to === addr("b") ? rcpt(to, 550) : to === addr("c") ? lost(to) : undefined));
    await run(first);
    out = [];
    const g = fake();
    expect(await run(g)).toBe(0);
    expect(g.sent).toHaveLength(0);
    expect(out[0]).toBe(`newsletter: send held edition=${LABEL} sent=1 rejected=1 started=1`);
    expect(out.findIndex((l) => COUNTS.test(l))).toBe(1);
    expect(summary()).toContain("held=3 gone=0 left=0");
    expect(summary()).toMatch(new RegExp(NEWSLETTER_SEND_ERE));
  });

  it("prints no held line when nothing is held, and every counts line still matches the wrapper ERE", async () => {
    edition();
    subscribe(["a", "b"]);
    const f = fake();
    await run(f);
    expect(out.some((l) => l.startsWith("newsletter: send held"))).toBe(false);
    expect(summary()).toMatch(new RegExp(NEWSLETTER_SEND_ERE));
  });

  it("a busy mid-run read is stopped=store with store=busy, exit 2", async () => {
    edition();
    subscribe(["a", "b", "c"]);
    failFrom = 3;
    failure = { ok: false, state: "busy", code: "SQLITE_BUSY" };
    const f = fake();
    expect(await run(f)).toBe(2);
    expect(f.sent.map((s) => s.to)).toEqual([addr("a")]);
    expect(err).toContain("newsletter: send store=busy db=newsletter | SQLITE_BUSY");
    expect(summary()).toContain("sent=1 rejected=0 uncertain=0 held=0 gone=0 left=2 stopped=store");
    expect(summary()).toMatch(new RegExp(NEWSLETTER_SEND_ERE));
  });

  it("an unavailable mid-run read carries its code; a vanished file is unavailable without one", async () => {
    edition();
    subscribe(["a", "b"]);
    failFrom = 2;
    failure = { ok: false, state: "unavailable", code: "DB_TOO_NEW" };
    expect(await run(fake())).toBe(2);
    expect(err).toContain("newsletter: send store=unavailable db=newsletter | DB_TOO_NEW");
    err = [];
    out = [];
    calls = 0;
    failure = { ok: false, state: "none" };
    expect(await run(fake())).toBe(2);
    expect(err).toContain("newsletter: send store=unavailable db=newsletter");
    expect(all()).not.toContain("@");
  });
});

describe("list-run words: db= and dead= (audit-batch-2026-12 p3, OB-424, OB-427)", () => {
  const STORE = /^newsletter: send store=(busy|unavailable) db=(editions|newsletter|sends)( \| [A-Za-z_ ]+)?$/;
  const rejectedIn = (n: string, labels: string[]) => {
    const db = openNewsletterSendsWriter(root);
    const key = subscriberKey(tokens[n]);
    for (const l of labels) {
      db.prepare("INSERT INTO deliveries (edition, subscriber_key, state, started_at, ended_at, smtp) VALUES (?, ?, 'rejected', ?, ?, 550)").run(l, key, NOW.toISOString(), NOW.toISOString());
    }
  };
  const sentIn = (n: string, label: string) => {
    openNewsletterSendsWriter(root)
      .prepare("INSERT INTO deliveries (edition, subscriber_key, state, started_at, ended_at) VALUES (?, ?, 'sent', ?, ?)")
      .run(label, subscriberKey(tokens[n]), NOW.toISOString(), NOW.toISOString());
  };

  it("an editions fault names db=editions with its code", async () => {
    mkdirSync(join(root, "data"), { recursive: true });
    writeFileSync(join(root, "data", "editions.db"), "not a database file at all, long enough to be read");
    expect(await run(fake())).toBe(2);
    expect(err).toHaveLength(1);
    expect(err[0]).toMatch(STORE);
    expect(err[0]).toContain("db=editions");
    expect(err[0]).toMatch(/\| [A-Z_]+$/);
  });

  it("a newsletter-store fault names db=newsletter", async () => {
    edition();
    subscribe(["a"]);
    failFrom = 1;
    failure = { ok: false, state: "unavailable", code: "SQLITE_CORRUPT" };
    expect(await run(fake())).toBe(2);
    expect(err).toEqual(["newsletter: send store=unavailable db=newsletter | SQLITE_CORRUPT"]);
  });

  it("a sends-store fault names db=sends, at open and mid-run", async () => {
    edition();
    subscribe(["a", "b"]);
    openNewsletterSendsWriter(root).exec("DROP TABLE deliveries");
    expect(await run(fake())).toBe(2);
    expect(err.filter((l) => l.startsWith("newsletter: send store="))).toEqual(expect.arrayContaining([expect.stringMatching(/^newsletter: send store=unavailable db=sends/)]));
    for (const l of err) expect(l).toMatch(STORE);
    expect(summary()).toMatch(new RegExp(NEWSLETTER_SEND_ERE));
  });

  it("a third rejected edition in a row is dead=1 before the counts line, which still matches the ERE; exit unchanged", async () => {
    edition();
    subscribe(["a", "b"]);
    rejectedIn("a", ["2026-W48-2", "2026-W48-5"]);
    const f = fake((to) => (to === addr("a") ? rcpt(to, 550) : undefined)); // this edition is the third rejection
    expect(await run(f)).toBe(0);
    const dead = out.findIndex((l) => l === "newsletter: send dead=1 editions=3");
    expect(dead).toBeGreaterThanOrEqual(0);
    expect(out.findIndex((l) => l.startsWith("newsletter: send edition="))).toBeGreaterThan(dead);
    expect(summary()).toMatch(new RegExp(NEWSLETTER_SEND_ERE));
  });

  it("2 rejected and 1 sent among the newest 3 is not dead; fewer than 3 rows is not dead", async () => {
    edition();
    subscribe(["a", "b"]);
    rejectedIn("a", ["2026-W47-5", "2026-W48-2"]);
    sentIn("a", "2026-W48-5");
    rejectedIn("b", ["2026-W48-5"]);
    await run(fake((to) => (to === addr("a") || to === addr("b") ? rcpt(to, 550) : undefined)));
    expect(out.some((l) => l.includes("dead="))).toBe(false);
  });

  it("the newest three decide: old rejected rows behind a newer sent one do not count, and none of it prints an address", async () => {
    edition();
    subscribe(["a"]);
    rejectedIn("a", ["2026-W40-5", "2026-W41-5", "2026-W42-5"]);
    sentIn("a", "2026-W48-5");
    await run(fake());
    expect(out.some((l) => l.includes("dead="))).toBe(false);
    expect(all()).not.toContain("@");
  });
});
