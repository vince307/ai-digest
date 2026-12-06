import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  CONFIRM_TTL_DAYS,
  PENDING_CAP,
  SIGNUP_LIMITS,
  SUBSCRIBER_CAP,
  closeNewsletterDbs,
  confirm,
  confirmedSubscribers,
  confirmedCountAtOrBefore,
  confirmedTokensAtOrBefore,
  isConfirmed,
  counts,
  newsletterDbPath,
  newsletterMigrationsDir,
  openNewsletterWriter,
  prune,
  recordSignup,
  removeByAddress,
  unsubscribe,
  withNewsletterRead,
  type SignupResult,
} from "./newsletter";
import { clearReadOnlyHandles } from "./read-only";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-11-29T10:00:00.000Z");
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const at = (ms: number) => new Date(T0.getTime() + ms);
const w = () => openNewsletterWriter(env);
const addr = (n: number | string) => `zzsub-${n}@reader.invalid`;
const n = (sql: string, ...args: unknown[]) => (w().prepare(sql).get(...args) as { n: number }).n;
type Mail = Extract<SignupResult, { kind: "mail" }>;
const mail = (address: string, now = T0): Mail => {
  const r = recordSignup(w(), address, now);
  if (r.kind !== "mail") throw new Error(`signup ${r.kind}`);
  return r;
};
const confirmed = (address: string, now = T0) => {
  const m = mail(address, now);
  expect(confirm(w(), m.confirmToken, now)).toBe("ok");
  return m;
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "newsletter-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeNewsletterDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("track and absent file", () => {
  it("a reader answers none and creates nothing", () => {
    expect(withNewsletterRead(env, () => 1)).toEqual({ ok: false, state: "none" });
    expect(existsSync(newsletterDbPath(env)!)).toBe(false);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("the first write creates data/newsletter.db at user_version 1 and the track is exactly 0001", () => {
    expect(newsletterDbPath(env)).toBe(join(root, "data", "newsletter.db"));
    w();
    expect(existsSync(newsletterDbPath(env)!)).toBe(true);
    expect(w().pragma("user_version", { simple: true })).toBe(1);
    expect(withNewsletterRead(env, (db) => db.pragma("user_version", { simple: true }))).toEqual({ ok: true, value: 1 });
    expect(readdirSync(newsletterMigrationsDir)).toEqual(["0001_subscribers.sql"]);
  });

  it("applying 0001 again to a file holding the tables at user_version 0 succeeds", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(newsletterDbPath(env)!);
    raw.exec(readFileSync(join(newsletterMigrationsDir, "0001_subscribers.sql"), "utf8"));
    raw.pragma("user_version = 0");
    raw.close();
    expect(() => w()).not.toThrow();
    expect(w().pragma("user_version", { simple: true })).toBe(1);
  });

  it("a file with a newer user_version is unavailable to the reader", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(newsletterDbPath(env)!);
    raw.exec(readFileSync(join(newsletterMigrationsDir, "0001_subscribers.sql"), "utf8"));
    raw.pragma("user_version = 2");
    raw.close();
    expect(withNewsletterRead(env, () => 1)).toMatchObject({ ok: false, state: "unavailable", code: "DB_TOO_NEW" });
  });

  it("a failure carries the code of a busy and a too-new file, none for an absent file or no root", () => {
    expect(withNewsletterRead(env, () => 1)).toEqual({ ok: false, state: "none" });
    expect(withNewsletterRead({}, () => 1)).toEqual({ ok: false, state: "unavailable" });
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(newsletterDbPath(env)!);
    raw.exec(readFileSync(join(newsletterMigrationsDir, "0001_subscribers.sql"), "utf8"));
    raw.pragma("user_version = 1");
    raw.close();
    const busy = withNewsletterRead(env, () => {
      throw Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
    });
    expect(busy).toEqual({ ok: false, state: "busy", code: "SQLITE_BUSY" });
  });

  it("the reader never writes and never creates through the writer path", () => {
    w();
    closeNewsletterDbs();
    const r = withNewsletterRead(env, (db) => {
      expect(() => db.prepare("INSERT INTO signup_mails (sent_at) VALUES ('x')").run()).toThrow();
      return counts(db, T0);
    });
    expect(r).toEqual({ ok: true, value: { confirmed: 0, pending: 0 } });
  });

  it("no root is unavailable", () => {
    expect(withNewsletterRead({}, () => 1)).toEqual({ ok: false, state: "unavailable" });
  });
});

describe("recordSignup", () => {
  it("a new address is inserted pending with a confirm hash, one mail row and two distinct tokens", () => {
    const m = mail(addr("a"));
    expect(m.confirmToken).not.toBe(m.unsubscribeToken);
    expect(m.confirmToken.length).toBeGreaterThanOrEqual(40);
    const row = w().prepare("SELECT * FROM subscribers").get() as Record<string, string | null>;
    expect(row).toMatchObject({ address: addr("a"), state: "pending", unsubscribe_token: m.unsubscribeToken, last_mail_at: T0.toISOString() });
    expect(row.confirm_hash).not.toBe(m.confirmToken); // stored hashed
    expect(row.confirm_expires_at).toBe(new Date(T0.getTime() + CONFIRM_TTL_DAYS * DAY).toISOString());
    expect(n("SELECT COUNT(*) AS n FROM signup_mails")).toBe(1);
  });

  it("the same pending address within 24 h is quiet and writes nothing", () => {
    mail(addr("a"));
    expect(recordSignup(w(), addr("a"), at(HOUR))).toEqual({ kind: "quiet" });
    expect(n("SELECT COUNT(*) AS n FROM signup_mails")).toBe(1);
  });

  it("a pending address after 24 h gets a new confirm hash and a mail; the old link is unknown, the unsubscribe token stays", () => {
    const first = mail(addr("a"));
    const second = mail(addr("a"), at(DAY + MIN));
    expect(second.confirmToken).not.toBe(first.confirmToken);
    expect(second.unsubscribeToken).toBe(first.unsubscribeToken);
    expect(confirm(w(), first.confirmToken, at(DAY + 2 * MIN))).toBe("unknown");
    expect(confirm(w(), second.confirmToken, at(DAY + 2 * MIN))).toBe("ok");
  });

  it("a confirmed address is quiet", () => {
    confirmed(addr("a"));
    expect(recordSignup(w(), addr("a"), at(2 * DAY))).toEqual({ kind: "quiet" });
  });

  it("the global cap answers capped for everyone, a confirmed address included (caps come before the lookup)", () => {
    confirmed(addr("known"));
    for (let i = 1; i < SIGNUP_LIMITS.global24h; i++) mail(addr(i), at(i * MIN));
    expect(n("SELECT COUNT(*) AS n FROM signup_mails")).toBe(SIGNUP_LIMITS.global24h);
    expect(recordSignup(w(), addr("new"), at(HOUR))).toEqual({ kind: "capped" });
    expect(recordSignup(w(), addr("known"), at(HOUR))).toEqual({ kind: "capped" });
    expect(recordSignup(w(), addr(1), at(HOUR))).toEqual({ kind: "capped" });
  });

  it("the global cap frees after 24 h", () => {
    for (let i = 0; i < SIGNUP_LIMITS.global24h; i++) mail(addr(i), at(i * MIN));
    expect(recordSignup(w(), addr("late"), at(DAY + 21 * MIN)).kind).toBe("mail");
  });

  it("the pending cap answers full_pending for everyone, a confirmed address included", () => {
    const db = w();
    const ins = db.prepare(
      "INSERT INTO subscribers (address, state, consent_version, created_at, confirm_hash, confirm_expires_at, unsubscribe_token) VALUES (?, 'pending', 'v', ?, ?, ?, ?)",
    );
    for (let i = 0; i < PENDING_CAP; i++) ins.run(addr(`p${i}`), T0.toISOString(), `h${i}`, at(DAY).toISOString(), `u${i}`);
    expect(recordSignup(db, addr("new"), T0)).toEqual({ kind: "full_pending" });
    db.prepare("INSERT INTO subscribers (address, state, consent_version, created_at, confirm_hash, confirm_expires_at, unsubscribe_token) VALUES (?, 'confirmed', 'v', ?, 'hc', ?, 'uc')").run(addr("c"), T0.toISOString(), at(DAY).toISOString());
    expect(recordSignup(db, addr("c"), T0)).toEqual({ kind: "full_pending" });
  });

  it("expired pending rows do not count toward the pending cap (they are pruned first)", () => {
    const db = w();
    const ins = db.prepare(
      "INSERT INTO subscribers (address, state, consent_version, created_at, confirm_hash, confirm_expires_at, unsubscribe_token) VALUES (?, 'pending', 'v', ?, ?, ?, ?)",
    );
    for (let i = 0; i < PENDING_CAP; i++) ins.run(addr(`p${i}`), T0.toISOString(), `h${i}`, at(-HOUR).toISOString(), `u${i}`);
    expect(recordSignup(db, addr("new"), T0).kind).toBe("mail");
    expect(n("SELECT COUNT(*) AS n FROM subscribers")).toBe(1);
  });
});

describe("confirm", () => {
  it("ok moves the row to confirmed and keeps the hash; a repeat is ok and changes nothing", () => {
    const m = mail(addr("a"));
    expect(confirm(w(), m.confirmToken, at(HOUR))).toBe("ok");
    const row = w().prepare("SELECT state, confirmed_at FROM subscribers").get();
    expect(row).toEqual({ state: "confirmed", confirmed_at: at(HOUR).toISOString() });
    expect(confirm(w(), m.confirmToken, at(2 * HOUR))).toBe("ok");
    expect(w().prepare("SELECT state, confirmed_at FROM subscribers").get()).toEqual(row);
  });

  it("an unknown or empty token is unknown", () => {
    mail(addr("a"));
    expect(confirm(w(), "nope", T0)).toBe("unknown");
    expect(confirm(w(), "", T0)).toBe("unknown");
  });

  it("is expired once the seven days have passed and the row stays pending", () => {
    const m = mail(addr("a"));
    expect(confirm(w(), m.confirmToken, at(CONFIRM_TTL_DAYS * DAY + MIN))).toBe("expired");
    expect(w().prepare("SELECT state FROM subscribers").get()).toEqual({ state: "pending" });
    expect(confirm(w(), m.confirmToken, at(CONFIRM_TTL_DAYS * DAY - MIN))).toBe("ok");
  });

  it("is full at the subscriber cap and leaves the row pending", () => {
    const db = w();
    const ins = db.prepare(
      "INSERT INTO subscribers (address, state, consent_version, created_at, confirm_hash, confirm_expires_at, unsubscribe_token, confirmed_at) VALUES (?, 'confirmed', 'v', ?, ?, ?, ?, ?)",
    );
    for (let i = 0; i < SUBSCRIBER_CAP; i++) ins.run(addr(`c${i}`), T0.toISOString(), `ch${i}`, T0.toISOString(), `cu${i}`, T0.toISOString());
    const m = mail(addr("late"));
    expect(confirm(db, m.confirmToken, T0)).toBe("full");
    expect(db.prepare("SELECT state FROM subscribers WHERE address = ?").get(addr("late"))).toEqual({ state: "pending" });
  });
});

describe("unsubscribe and remove", () => {
  it("unsubscribe deletes the row (pending or confirmed) once, then is unknown", () => {
    const a = confirmed(addr("a"));
    const b = mail(addr("b"));
    expect(unsubscribe(w(), a.unsubscribeToken)).toBe("ok");
    expect(unsubscribe(w(), a.unsubscribeToken)).toBe("unknown");
    expect(unsubscribe(w(), b.unsubscribeToken)).toBe("ok");
    expect(n("SELECT COUNT(*) AS n FROM subscribers")).toBe(0);
    expect(unsubscribe(w(), "")).toBe("unknown");
  });

  it("removeByAddress deletes that address only", () => {
    confirmed(addr("a"));
    confirmed(addr("b"));
    expect(removeByAddress(w(), addr("a"))).toBe("ok");
    expect(removeByAddress(w(), addr("a"))).toBe("not_found");
    expect(n("SELECT COUNT(*) AS n FROM subscribers")).toBe(1);
  });
});

describe("counts and prune", () => {
  it("counts confirmed and unexpired pending only", () => {
    confirmed(addr("a"));
    mail(addr("b"));
    mail(addr("c"), at(-8 * DAY));
    expect(counts(w(), T0)).toEqual({ confirmed: 1, pending: 1 });
  });

  it("prune deletes expired pending rows and signup_mails older than 24 h, and nothing else", () => {
    confirmed(addr("keep"), at(-9 * DAY));
    mail(addr("fresh"), at(-HOUR));
    w()
      .prepare("INSERT INTO subscribers (address, state, consent_version, created_at, confirm_hash, confirm_expires_at, unsubscribe_token) VALUES (?, 'pending', 'v', ?, 'hs', ?, 'us')")
      .run(addr("stale"), at(-8 * DAY).toISOString(), at(-DAY).toISOString());
    w().prepare("INSERT INTO signup_mails (subscriber_id, sent_at) VALUES (1, ?)").run(at(-2 * DAY).toISOString());
    const r = prune(w(), T0);
    expect(r).toEqual({ deleted: 1 });
    expect(w().prepare("SELECT address FROM subscribers ORDER BY address").all()).toEqual([{ address: addr("fresh") }, { address: addr("keep") }]);
    expect(n("SELECT COUNT(*) AS n FROM signup_mails")).toBe(1);
  });
});

describe("confirmedSubscribers and isConfirmed", () => {
  it("returns confirmed rows only, ordered by confirmed_at, with the raw unsubscribe token", () => {
    const late = confirmed(addr("late"), at(2 * MIN));
    const early = confirmed(addr("early"), at(MIN));
    mail(addr("pending"), at(3 * MIN));
    expect(confirmedSubscribers(w())).toEqual([
      { address: addr("early"), unsubscribeToken: early.unsubscribeToken },
      { address: addr("late"), unsubscribeToken: late.unsubscribeToken },
    ]);
  });

  it("is capped at SUBSCRIBER_CAP and leaves the newest out", () => {
    const db = w();
    const ins = db.prepare(
      "INSERT INTO subscribers (address, state, consent_version, created_at, confirm_hash, confirm_expires_at, confirmed_at, unsubscribe_token) VALUES (?, 'confirmed', 'v', ?, ?, ?, ?, ?)",
    );
    for (let i = 0; i < SUBSCRIBER_CAP + 1; i++) {
      const t = at(i * MIN).toISOString();
      ins.run(addr(i), t, `h${i}`, t, t, `u${i}`);
    }
    const rows = confirmedSubscribers(db);
    expect(rows).toHaveLength(SUBSCRIBER_CAP);
    expect(rows.map((r) => r.address)).not.toContain(addr(SUBSCRIBER_CAP));
    expect(rows[0]?.address).toBe(addr(0));
  });

  it("isConfirmed is true for a confirmed token, false for pending, unknown and after unsubscribe", () => {
    const m = confirmed(addr("a"));
    const p = mail(addr("p"));
    expect(isConfirmed(w(), m.unsubscribeToken)).toBe(true);
    expect(isConfirmed(w(), p.unsubscribeToken)).toBe(false);
    expect(isConfirmed(w(), "nope")).toBe(false);
    expect(unsubscribe(w(), m.unsubscribeToken)).toBe("ok");
    expect(isConfirmed(w(), m.unsubscribeToken)).toBe(false);
  });
});

describe("confirmedTokensAtOrBefore", () => {
  it("returns the tokens of confirmed rows confirmed at or before the moment, never pending, unsubscribed or later ones", () => {
    const a = confirmed(addr("a"), at(MIN));
    const edge = confirmed(addr("edge"), at(2 * MIN));
    confirmed(addr("later"), at(3 * MIN));
    mail(addr("pending"), at(MIN));
    const gone = confirmed(addr("gone"), at(MIN));
    expect(unsubscribe(w(), gone.unsubscribeToken)).toBe("ok");
    const tokens = confirmedTokensAtOrBefore(w(), at(2 * MIN).toISOString());
    expect([...tokens].sort()).toEqual([a.unsubscribeToken, edge.unsubscribeToken].sort());
    expect(tokens.length).toBe(confirmedCountAtOrBefore(w(), at(2 * MIN).toISOString()));
  });
});
