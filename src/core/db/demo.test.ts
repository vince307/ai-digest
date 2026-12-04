import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "./open";
import { clearReadOnlyHandles } from "./read-only";
import {
  DEMO_LINK_LIMITS,
  DEMO_RETENTION_DAYS,
  DEMO_SAMPLE_LIMITS,
  DEMO_SESSION_DAYS,
  DEMO_UNCONFIRMED_DAYS,
  closeDemoDbs,
  consumeToken,
  countNew7d,
  counts,
  demoDbPath,
  demoMigrationsDir,
  endSession,
  listContacts,
  openDemoWriter,
  prune,
  recordSample,
  removeContact,
  requestLink,
  sampleAllowed,
  sessionContact,
  withDemoRead,
} from "./demo";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-12-04T10:00:00.000Z");
const MIN = 60_000;
const DAY = 86_400_000;
const at = (ms: number) => new Date(T0.getTime() + ms);
const w = () => openDemoWriter(env);
const count = (table: string, where = "1=1"): number => (w().prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${where}`).get() as { n: number }).n;
const link = (address: string, now = T0) => {
  const r = requestLink(w(), address, now);
  if (!r.ok) throw new Error(`capped ${r.capped}`);
  return r;
};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "demo-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeDemoDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("demo store creation and reads", () => {
  it("only a writer creates the file; withDemoRead answers none without creating it", () => {
    expect(withDemoRead(env, () => 1)).toEqual({ ok: false, state: "none" });
    expect(existsSync(demoDbPath(env)!)).toBe(false);
    w();
    expect(existsSync(demoDbPath(env)!)).toBe(true);
    expect(withDemoRead(env, () => 7)).toEqual({ ok: true, value: 7 });
  });

  it("the first write creates data/demo.db at user_version 1 and the track is exactly 0001", () => {
    expect(readdirSync(demoMigrationsDir)).toEqual(["0001_demo.sql"]);
    w();
    expect(w().pragma("user_version", { simple: true })).toBe(1);
  });

  it("a file newer than this code's track is unavailable (DB_TOO_NEW), never migrated or written", () => {
    w();
    closeDemoDbs();
    const raw = new Database(demoDbPath(env)!);
    raw.pragma("user_version = 2");
    raw.close();
    clearReadOnlyHandles();
    expect(withDemoRead(env, () => 1)).toEqual({ ok: false, state: "unavailable" });
    const check = new Database(demoDbPath(env)!, { readonly: true });
    expect(check.pragma("user_version", { simple: true })).toBe(2);
    check.close();
  });

  it("the limits and windows are the stated constants", () => {
    expect(DEMO_LINK_LIMITS).toEqual({ perContact24h: 3, global24h: 10 });
    expect(DEMO_SAMPLE_LIMITS).toEqual({ perContact24h: 1, global24h: 5 });
    expect([DEMO_SESSION_DAYS, DEMO_RETENTION_DAYS, DEMO_UNCONFIRMED_DAYS]).toEqual([7, 365, 7]);
  });
});

describe("requestLink", () => {
  it("stores the contact with consent and a token only as a 64-hex hash", () => {
    const r = link("Demo-A@Example.test");
    expect(r.token.length).toBeGreaterThan(20);
    const row = w().prepare("SELECT token_hash FROM tokens").get() as { token_hash: string };
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.token_hash).not.toBe(r.token);
    const c = w().prepare("SELECT address, consent_at FROM contacts").get() as { address: string; consent_at: string };
    expect(c.consent_at).toBe(T0.toISOString());
  });

  it("caps the 4th request of one contact within 24 h and allows again after 24 h", () => {
    for (let i = 0; i < DEMO_LINK_LIMITS.perContact24h; i++) link("a@demo.test", at(i * MIN));
    expect(requestLink(w(), "a@demo.test", at(10 * MIN))).toEqual({ ok: false, capped: "contact" });
    expect(requestLink(w(), "a@demo.test", at(DAY + 3 * MIN))).toMatchObject({ ok: true });
  });

  it("caps the 11th global request", () => {
    for (let i = 0; i < DEMO_LINK_LIMITS.global24h; i++) link(`g${i}@demo.test`, at(i * MIN));
    expect(requestLink(w(), "late@demo.test", at(20 * MIN))).toEqual({ ok: false, capped: "global" });
    expect(requestLink(w(), "late@demo.test", at(DAY + 20 * MIN))).toMatchObject({ ok: true });
  });

  it("a capped request writes no contact, request or token row", () => {
    for (let i = 0; i < DEMO_LINK_LIMITS.global24h; i++) link(`g${i}@demo.test`, at(i * MIN));
    const before = [count("contacts"), count("link_requests"), count("tokens")];
    expect(requestLink(w(), "new@demo.test", at(30 * MIN))).toEqual({ ok: false, capped: "global" });
    for (let i = 0; i < DEMO_LINK_LIMITS.perContact24h; i++) link("c@demo.test", at(2 * DAY + i * MIN));
    const mid = [count("contacts"), count("link_requests"), count("tokens")];
    expect(requestLink(w(), "c@demo.test", at(2 * DAY + 9 * MIN))).toEqual({ ok: false, capped: "contact" });
    expect([count("contacts"), count("link_requests"), count("tokens")]).toEqual(mid);
    expect(before).toEqual([10, 10, 10]);
    expect(count("contacts", "address = 'new@demo.test'")).toBe(0);
  });
});

describe("consumeToken, sessions", () => {
  it("opens a session once: the second consume of one token is invalid; an expired token is invalid", () => {
    const r = link("a@demo.test");
    const first = consumeToken(w(), r.token, at(MIN));
    expect(first).not.toBe("invalid");
    expect(consumeToken(w(), r.token, at(2 * MIN))).toBe("invalid");
    const late = link("b@demo.test", at(DAY));
    expect(consumeToken(w(), late.token, at(DAY + 16 * MIN))).toBe("invalid");
    expect(consumeToken(w(), "unknown-token", at(MIN))).toBe("invalid");
  });

  it("two handles: a token spent through one is invalid through the other", () => {
    const r = link("a@demo.test");
    const other = openDatabase(demoDbPath(env)!, demoMigrationsDir);
    try {
      expect(consumeToken(other, r.token, at(MIN))).not.toBe("invalid");
      expect(consumeToken(w(), r.token, at(MIN))).toBe("invalid");
    } finally {
      other.close();
    }
  });

  it("sets entries, first_entry_at once and last_entry_at each time", () => {
    const a = link("a@demo.test");
    consumeToken(w(), a.token, at(MIN));
    const b = link("a@demo.test", at(2 * DAY));
    consumeToken(w(), b.token, at(2 * DAY + MIN));
    const c = listContacts(w())[0];
    expect(c.entries).toBe(2);
    expect(c.firstEntryAt).toBe(at(MIN).toISOString());
    expect(c.lastEntryAt).toBe(at(2 * DAY + MIN).toISOString());
  });

  it("a session resolves to its contact, expires after 7 days and ends on endSession; stored as a hash", () => {
    const r = link("who@demo.test");
    const s = consumeToken(w(), r.token, T0);
    if (s === "invalid") throw new Error("invalid");
    expect(w().prepare("SELECT token_hash FROM sessions").get()).toMatchObject({ token_hash: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(sessionContact(w(), s.sessionToken, at(DAY))).toEqual({ contactId: s.contactId, address: "who@demo.test" });
    expect(sessionContact(w(), s.sessionToken, at(DEMO_SESSION_DAYS * DAY - MIN))).not.toBeNull();
    expect(sessionContact(w(), s.sessionToken, at(DEMO_SESSION_DAYS * DAY + MIN))).toBeNull();
    endSession(w(), s.sessionToken);
    expect(sessionContact(w(), s.sessionToken, at(MIN))).toBeNull();
  });
});

describe("samples", () => {
  const contact = (a: string, now = T0) => link(a, now).contactId;
  it("caps the 2nd sample of a contact and the 6th global one within 24 h", () => {
    const id = contact("s@demo.test");
    expect(sampleAllowed(w(), id, T0)).toBe("ok");
    recordSample(w(), id, "2026-W49-5", "sent", T0);
    expect(sampleAllowed(w(), id, at(MIN))).toBe("contact");
    expect(sampleAllowed(w(), id, at(DAY + MIN))).toBe("ok");
    for (let i = 0; i < DEMO_SAMPLE_LIMITS.global24h - 1; i++) recordSample(w(), contact(`o${i}@demo.test`, at(i)), null, "sent", at(MIN));
    const fresh = contact("fresh@demo.test", at(2 * MIN));
    expect(sampleAllowed(w(), fresh, at(3 * MIN))).toBe("global");
  });
});

describe("removeContact", () => {
  it("ends that contact's session and keeps the global request count", () => {
    const r = link("gone@demo.test");
    const s = consumeToken(w(), r.token, T0);
    if (s === "invalid") throw new Error("invalid");
    const requests = count("link_requests");
    expect(removeContact(w(), "gone@demo.test")).toBe("ok");
    expect(sessionContact(w(), s.sessionToken, at(MIN))).toBeNull();
    // The cascade itself, not only the JOIN in `sessionContact`: no session row survives the contact.
    expect(count("sessions")).toBe(0);
    expect(count("tokens")).toBe(0);
    expect(count("link_requests")).toBe(requests);
    expect(count("contacts")).toBe(0);
    expect(removeContact(w(), "gone@demo.test")).toBe("not_found");
  });
});

describe("listing and counts", () => {
  it("lists only contacts that entered, newest first, and counts them", () => {
    link("never@demo.test");
    const a = link("a@demo.test");
    consumeToken(w(), a.token, at(MIN));
    const b = link("b@demo.test", at(DAY));
    consumeToken(w(), b.token, at(DAY + MIN));
    expect(listContacts(w()).map((c) => c.address)).toEqual(["b@demo.test", "a@demo.test"]);
    expect(counts(w(), at(DAY + 2 * MIN))).toEqual({ contacts: 2, new7d: 2, sessions: 2 });
    expect(countNew7d(w(), at(8 * DAY))).toBe(1);
  });
});

describe("prune", () => {
  const enter = (address: string, now: Date) => {
    const r = link(address, now);
    consumeToken(w(), r.token, now);
  };
  it("deletes a contact 366 days after its last entry and keeps one at 364", () => {
    enter("old@demo.test", T0);
    enter("recent@demo.test", at(2 * DAY));
    prune(w(), at(366 * DAY));
    expect(listContacts(w()).map((c) => c.address)).toEqual(["recent@demo.test"]);
    const kept = prune(w(), at(2 * DAY + 364 * DAY));
    expect(kept.contacts).toBe(1);
    expect(kept.deleted).toBe(0);
    const gone = prune(w(), at(2 * DAY + 366 * DAY));
    expect(gone.contacts).toBe(0);
  });

  it("deletes a never-entered contact after 7 days only", () => {
    link("never@demo.test");
    expect(prune(w(), at(6 * DAY)).deleted).toBe(0);
    expect(count("contacts")).toBe(1);
    expect(prune(w(), at(8 * DAY)).deleted).toBe(1);
    expect(count("contacts")).toBe(0);
  });

  it("keeps request rows younger than 2 days, drops older rows, used tokens and expired sessions", () => {
    enter("a@demo.test", T0);
    prune(w(), at(DAY));
    expect(count("link_requests")).toBe(1);
    expect(count("tokens", "used_at IS NOT NULL")).toBe(0);
    enter("b@demo.test", at(3 * DAY));
    prune(w(), at(11 * DAY));
    expect(count("link_requests")).toBe(0);
    expect(count("sessions")).toBe(0);
  });
});
