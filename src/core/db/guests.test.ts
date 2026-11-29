import Database from "better-sqlite3";
import { existsSync, mkdirSync, readdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearReadOnlyHandles } from "./read-only";
import {
  GUEST_CAP,
  GUEST_LINK_LIMITS,
  INVITE_TTL_DAYS,
  closeGuestsDbs,
  consumeGuestToken,
  deleteGuest,
  deleteGuestSession,
  findGuestByAddress,
  findGuestSession,
  guestLinkAllowed,
  guestsDbPath,
  guestsMigrationsDir,
  insertGuest,
  issueGuestLoginToken,
  listGuests,
  openGuestsWriter,
  pruneGuests,
  recordGuestLinkRequest,
  replaceInvite,
  setDisabled,
  setEnabled,
  withGuestsRead,
} from "./guests";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-11-28T10:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const MIN = 60_000;
const DAY = 86_400_000;
const w = () => openGuestsWriter(env);
const count = (table: string, where = "1=1"): number =>
  (w().prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get() as { n: number }).n;
const invite = (address: string, now = T0) => {
  const r = insertGuest(w(), address, now);
  if (r.kind !== "ok") throw new Error(`insert ${r.kind}`);
  return r;
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "guests-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeGuestsDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("track and absent file", () => {
  it("a reader answers none and creates nothing", () => {
    expect(withGuestsRead(env, () => 1)).toEqual({ ok: false, state: "none" });
    expect(existsSync(guestsDbPath(env)!)).toBe(false);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("the first write creates data/guests.db at user_version 1 and the track is exactly 0001", () => {
    expect(guestsDbPath(env)).toBe(join(root, "data", "guests.db"));
    w();
    expect(existsSync(guestsDbPath(env)!)).toBe(true);
    expect(w().pragma("user_version", { simple: true })).toBe(1);
    const r = withGuestsRead(env, (db) => db.pragma("user_version", { simple: true }));
    expect(r).toEqual({ ok: true, value: 1 });
    expect(readdirSync(guestsMigrationsDir)).toEqual(["0001_guests.sql"]);
  });

  it("applying 0001 again to a file holding the tables at user_version 0 succeeds", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(guestsDbPath(env)!);
    raw.exec(readFileSync(join(guestsMigrationsDir, "0001_guests.sql"), "utf8"));
    raw.pragma("user_version = 0");
    raw.close();
    expect(() => w()).not.toThrow();
  });

  it("a newer user_version is unavailable for the reader", () => {
    mkdirSync(join(root, "data"), { recursive: true });
    const raw = new Database(guestsDbPath(env)!);
    raw.pragma("user_version = 2");
    raw.close();
    expect(withGuestsRead(env, () => 1)).toEqual({ ok: false, state: "unavailable" });
  });
});

describe("state, cascade and CHECKs", () => {
  it("derives invited, expired (the bound is still invited), active and disabled", () => {
    const a = invite("a@example.test");
    const exp = new Date(a.inviteExpiresAt);
    expect(exp.getTime()).toBe(T0.getTime() + INVITE_TTL_DAYS * DAY);
    const status = (now: Date) => listGuests(w(), now).find((g) => g.id === a.id)!.status;
    expect(status(exp)).toBe("invited");
    expect(status(new Date(exp.getTime() + 1))).toBe("expired");
    const tok = issueGuestLoginToken(w(), a.id, T0);
    expect(consumeGuestToken(w(), tok, at(MIN))).not.toBeNull();
    expect(status(at(30 * DAY))).toBe("active");
    setDisabled(w(), a.id, at(2 * MIN));
    expect(status(at(3 * MIN))).toBe("disabled");
  });

  it("enable returns to active when activated, else to invited with a fresh expiry", () => {
    const a = invite("a@example.test");
    const b = invite("b@example.test");
    consumeGuestToken(w(), issueGuestLoginToken(w(), a.id, T0), at(MIN));
    setDisabled(w(), a.id, at(MIN));
    setDisabled(w(), b.id, at(MIN));
    setEnabled(w(), a.id, at(2 * MIN));
    setEnabled(w(), b.id, at(2 * MIN));
    const rows = listGuests(w(), at(3 * MIN));
    expect(rows.find((g) => g.id === a.id)!.status).toBe("active");
    expect(rows.find((g) => g.id === b.id)!.status).toBe("invited");
  });

  it("removing a guest cascades tokens, sessions, link requests and logins", () => {
    const a = invite("a@example.test");
    const tok = issueGuestLoginToken(w(), a.id, T0);
    recordGuestLinkRequest(w(), a.id, T0);
    consumeGuestToken(w(), tok, at(MIN));
    expect(count("guest_tokens") + count("guest_sessions") + count("guest_link_requests") + count("guest_logins")).toBeGreaterThan(3);
    deleteGuest(w(), a.id);
    for (const t of ["guests", "guest_tokens", "guest_sessions", "guest_link_requests", "guest_logins"]) expect(count(t)).toBe(0);
  });

  it("refuses a duplicate address, the eleventh guest, and rows breaking a CHECK", () => {
    invite("a@example.test");
    expect(insertGuest(w(), "a@example.test", T0).kind).toBe("exists");
    for (let i = 1; i < GUEST_CAP; i++) invite(`g${i}@example.test`);
    expect(insertGuest(w(), "extra@example.test", T0).kind).toBe("cap");
    expect(() => w().prepare("INSERT INTO guests (address, state) VALUES ('x@example.test', 'bogus')").run()).toThrow();
    expect(() => w().prepare("INSERT INTO guest_tokens (token_hash, guest_id, kind, created_at, expires_at) VALUES ('h', 1, 'bogus', 'a', 'b')").run()).toThrow();
    expect(findGuestByAddress(w(), "a@example.test")?.address).toBe("a@example.test");
  });
});

describe("link limits and token issuing", () => {
  it("per guest 3 per 15 min and 10 per 24 h", () => {
    const a = invite("a@example.test");
    for (let i = 0; i < GUEST_LINK_LIMITS.per15min; i++) {
      expect(guestLinkAllowed(w(), a.id, at(i * 1000))).toBe(true);
      recordGuestLinkRequest(w(), a.id, at(i * 1000));
    }
    expect(guestLinkAllowed(w(), a.id, at(5000))).toBe(false);
    expect(guestLinkAllowed(w(), a.id, at(2000 + 15 * MIN + 1))).toBe(true);
    const day = (n: number) => at(n * 20 * MIN);
    for (let i = 3; i < GUEST_LINK_LIMITS.per24h; i++) recordGuestLinkRequest(w(), a.id, day(i));
    expect(guestLinkAllowed(w(), a.id, day(GUEST_LINK_LIMITS.per24h))).toBe(false);
    expect(guestLinkAllowed(w(), a.id, at(DAY + 21 * MIN))).toBe(true);
  });

  it("a global ceiling of 30 per 24 h across guests", () => {
    const gs = Array.from({ length: 10 }, (_, i) => invite(`g${i}@example.test`));
    gs.forEach((g, i) => {
      for (let k = 0; k < 3; k++) recordGuestLinkRequest(w(), g.id, at(i * 20 * MIN + k * 1000));
    });
    expect(count("guest_link_requests")).toBe(GUEST_LINK_LIMITS.global24h);
    expect(guestLinkAllowed(w(), gs[0]!.id, at(DAY - 1000))).toBe(false);
  });

  it("a request without an issued mail is not counted", () => {
    const a = invite("a@example.test");
    for (let i = 0; i < 5; i++) guestLinkAllowed(w(), a.id, at(i));
    issueGuestLoginToken(w(), a.id, T0);
    expect(count("guest_link_requests")).toBe(0);
    expect(guestLinkAllowed(w(), a.id, at(10))).toBe(true);
  });

  it("issuing a token voids only that guest's unused tokens", () => {
    const a = invite("a@example.test");
    const b = invite("b@example.test");
    const ta = issueGuestLoginToken(w(), a.id, T0);
    const tb = issueGuestLoginToken(w(), b.id, T0);
    const ta2 = issueGuestLoginToken(w(), a.id, at(1000));
    expect(consumeGuestToken(w(), ta, at(2000))).toBeNull();
    expect(consumeGuestToken(w(), tb, at(2000))?.guestId).toBe(b.id);
    expect(consumeGuestToken(w(), ta2, at(2000))?.guestId).toBe(a.id);
  });

  it("re-inviting gives a new token and expiry and voids the old unused ones", () => {
    const a = invite("a@example.test");
    const r = replaceInvite(w(), a.id, at(DAY));
    expect(new Date(r.inviteExpiresAt).getTime()).toBe(at(DAY).getTime() + INVITE_TTL_DAYS * DAY);
    expect(consumeGuestToken(w(), a.token, at(DAY + 1))).toBeNull();
    expect(consumeGuestToken(w(), r.token, at(DAY + 1))?.guestId).toBe(a.id);
  });
});

describe("consume and sessions", () => {
  it("activates an invited guest once and refuses a used token", () => {
    const a = invite("a@example.test");
    const first = consumeGuestToken(w(), a.token, at(MIN));
    expect(first?.guestId).toBe(a.id);
    expect(listGuests(w(), at(2 * MIN))[0]!.status).toBe("active");
    expect(listGuests(w(), at(2 * MIN))[0]!.activatedAt).toBe(at(MIN).toISOString());
    expect(consumeGuestToken(w(), a.token, at(2 * MIN))).toBeNull();
    expect(count("guest_logins")).toBe(1);
  });

  it("refuses an expired invitation (bound inclusive), an expired login token, a disabled and a removed guest", () => {
    const a = invite("a@example.test");
    expect(consumeGuestToken(w(), a.token, new Date(new Date(a.inviteExpiresAt).getTime() + 1))).toBeNull();
    const b = invite("b@example.test");
    expect(consumeGuestToken(w(), b.token, new Date(b.inviteExpiresAt))?.guestId).toBe(b.id);
    const c = invite("c@example.test");
    const tc = issueGuestLoginToken(w(), c.id, T0);
    expect(consumeGuestToken(w(), tc, at(15 * MIN + 1))).toBeNull();
    const d = invite("d@example.test");
    const td = issueGuestLoginToken(w(), d.id, T0);
    setDisabled(w(), d.id, at(1));
    expect(consumeGuestToken(w(), td, at(2))).toBeNull();
    const e = invite("e@example.test");
    const te = issueGuestLoginToken(w(), e.id, T0);
    deleteGuest(w(), e.id);
    expect(consumeGuestToken(w(), te, at(2))).toBeNull();
    expect(consumeGuestToken(w(), "unknown", at(2))).toBeNull();
  });

  it("refuses a still-valid login token of an invited guest once the invitation has expired", () => {
    const a = invite("a@example.test");
    const bound = new Date(a.inviteExpiresAt).getTime();
    // Issued 5 minutes before the invitation bound, so the token itself is valid for 10 more minutes after it.
    const t = issueGuestLoginToken(w(), a.id, new Date(bound - 5 * MIN));
    expect(consumeGuestToken(w(), t, new Date(bound + 1))).toBeNull();
    expect(listGuests(w(), new Date(bound + 1))[0]!.status).toBe("expired");
  });

  it("keeps the newest 20 logins per guest", () => {
    const a = invite("a@example.test");
    for (let i = 0; i < 25; i++) {
      const t = issueGuestLoginToken(w(), a.id, at(i * 1000));
      consumeGuestToken(w(), t, at(i * 1000 + 1));
    }
    expect(count("guest_logins", `guest_id = ${a.id}`)).toBe(20);
    const row = listGuests(w(), at(DAY / 2))[0]!;
    expect(row.logins).toHaveLength(20);
    expect(row.logins[0]).toBe(at(24 * 1000 + 1).toISOString());
  });

  it("a session resolves to the guest, logout and disable kill it at once", () => {
    const a = invite("a@example.test");
    const s = consumeGuestToken(w(), a.token, at(MIN))!;
    expect(findGuestSession(w(), s.session, at(2 * MIN))).toBe(a.id);
    expect(findGuestSession(w(), s.session, at(31 * DAY))).toBeNull();
    deleteGuestSession(w(), s.session);
    expect(findGuestSession(w(), s.session, at(2 * MIN))).toBeNull();
    const s2 = consumeGuestToken(w(), issueGuestLoginToken(w(), a.id, at(3 * MIN)), at(4 * MIN))!;
    expect(findGuestSession(w(), s2.session, at(5 * MIN))).toBe(a.id);
    setDisabled(w(), a.id, at(6 * MIN));
    expect(findGuestSession(w(), s2.session, at(7 * MIN))).toBeNull();
    expect(count("guest_sessions")).toBe(0);
  });

  it("prunes expired tokens, sessions and old link requests", () => {
    const a = invite("a@example.test");
    recordGuestLinkRequest(w(), a.id, T0);
    pruneGuests(w(), at(8 * DAY));
    expect(count("guest_link_requests")).toBe(0);
    expect(count("guest_tokens")).toBe(0);
    expect(count("guests")).toBe(1);
  });
});
