import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  closeNewsletterSendsDbs,
  createDeliveryStore,
  newsletterSendsDbPath,
  openNewsletterSendsWriter,
  deliveryRowCount,
  deliveryStates,
  subscriberKey,
  withNewsletterSendsRead,
} from "./newsletter-sends";
import { clearReadOnlyHandles } from "./read-only";

let root: string;
const T0 = new Date("2026-12-04T05:00:00.000Z");
const DAY = 86_400_000;
const ED = "2026-W49-5";
const K1 = subscriberKey("token-one");
const K2 = subscriberKey("token-two");
const store = () => createDeliveryStore(openNewsletterSendsWriter(root));
const state = (edition: string, key: string) =>
  (openNewsletterSendsWriter(root).prepare("SELECT state FROM deliveries WHERE edition = ? AND subscriber_key = ?").get(edition, key) as { state: string } | undefined)?.state;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "newsletter-sends-"));
});
afterEach(() => {
  closeNewsletterSendsDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("the file", () => {
  it("is created only by the writer", () => {
    expect(newsletterSendsDbPath(root)).toBe(join(root, "data", "newsletter-sends.db"));
    expect(existsSync(newsletterSendsDbPath(root))).toBe(false);
    openNewsletterSendsWriter(root);
    expect(existsSync(newsletterSendsDbPath(root))).toBe(true);
  });

  it("holds no address column", () => {
    const cols = (openNewsletterSendsWriter(root).prepare("PRAGMA table_info(deliveries)").all() as { name: string }[]).map((c) => c.name);
    expect(cols).toEqual(["edition", "subscriber_key", "state", "started_at", "ended_at", "smtp"]);
  });
});

describe("subscriberKey", () => {
  it("is 64 hex and never equals the token", () => {
    expect(K1).toMatch(/^[0-9a-f]{64}$/);
    expect(K1).not.toBe("token-one");
    expect(K1).not.toBe(K2);
    expect(subscriberKey("token-one")).toBe(K1);
  });
});

describe("begin", () => {
  it("answers begun the first time and the existing row's state afterwards", () => {
    const s = store();
    expect(s.begin(ED, K1, T0)).toBe("begun");
    expect(s.begin(ED, K1, T0)).toBe("started");
    s.markSent(ED, K1, T0);
    expect(s.begin(ED, K1, T0)).toBe("sent");
    expect(s.begin(ED, K2, T0)).toBe("begun");
    s.markRejected(ED, K2, 550, T0);
    expect(s.begin(ED, K2, T0)).toBe("rejected");
    expect(state(ED, K1)).toBe("sent");
    expect(state(ED, K2)).toBe("rejected");
  });

  it("is per edition", () => {
    const s = store();
    expect(s.begin(ED, K1, T0)).toBe("begun");
    expect(s.begin("2026-W50-2", K1, T0)).toBe("begun");
  });
});

describe("forget", () => {
  it("deletes a started row only", () => {
    const s = store();
    s.begin(ED, K1, T0);
    s.forget(ED, K1);
    expect(state(ED, K1)).toBeUndefined();
    expect(s.begin(ED, K1, T0)).toBe("begun");
    s.markSent(ED, K1, T0);
    s.forget(ED, K1);
    expect(state(ED, K1)).toBe("sent");
    s.begin(ED, K2, T0);
    s.markRejected(ED, K2, 550, T0);
    s.forget(ED, K2);
    expect(state(ED, K2)).toBe("rejected");
  });
});

describe("prune", () => {
  it("drops rows older than 35 days and keeps newer ones", () => {
    const s = store();
    s.begin("2026-W40-5", K1, new Date(T0.getTime() - 36 * DAY));
    s.begin("2026-W48-5", K2, new Date(T0.getTime() - 34 * DAY));
    expect(s.prune(T0)).toBe(1);
    expect(state("2026-W40-5", K1)).toBeUndefined();
    expect(state("2026-W48-5", K2)).toBe("started");
  });
});

describe("withNewsletterSendsRead", () => {
  it("answers none for an absent file and leaves it absent", () => {
    expect(withNewsletterSendsRead(root, () => 1)).toEqual({ ok: false, state: "none" });
    expect(existsSync(newsletterSendsDbPath(root))).toBe(false);
  });

  it("counts the rows of one edition on a populated store and cannot write", () => {
    const s = store();
    s.begin(ED, K1, T0);
    s.begin(ED, K2, T0);
    s.begin("2026-W50-2", K1, T0);
    closeNewsletterSendsDbs();
    const r = withNewsletterSendsRead(root, (db) => {
      expect(() => db.prepare("DELETE FROM deliveries").run()).toThrow();
      return [deliveryRowCount(db, ED), deliveryRowCount(db, "2026-W51-5")];
    });
    expect(r).toEqual({ ok: true, value: [2, 0] });
    clearReadOnlyHandles();
  });

  it("a busy fault carries its code", () => {
    store();
    closeNewsletterSendsDbs();
    const r = withNewsletterSendsRead(root, () => {
      throw Object.assign(new Error("locked"), { code: "SQLITE_BUSY" });
    });
    expect(r).toEqual({ ok: false, state: "busy", code: "SQLITE_BUSY" });
    clearReadOnlyHandles();
  });
});

describe("deliveryStates", () => {
  it("returns one entry per subscriber key of the edition with its state, nothing of other editions", () => {
    const st = store();
    st.begin(ED, K1, T0);
    st.markSent(ED, K1, T0);
    st.begin(ED, K2, T0);
    st.begin("2026-W51-5", K1, T0);
    st.markRejected("2026-W51-5", K1, 550, T0);
    const r = withNewsletterSendsRead(root, (db) => [deliveryStates(db, ED), deliveryStates(db, "2026-W50-5")]);
    expect(r.ok && [...r.value[0]!.entries()].sort()).toEqual([[K1, "sent"], [K2, "started"]].sort());
    expect(r.ok && r.value[1]!.size).toBe(0);
    clearReadOnlyHandles();
  });
});
