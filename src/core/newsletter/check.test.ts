import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NEWSLETTER_CHECK_ERE } from "../../../deploy/engine-line-fixtures";
import { closeEditionsDbs, createEditionStore, openEditionsWriter } from "../db/editions";
import { closeNewsletterDbs, confirm, openNewsletterWriter, recordSignup, unsubscribe } from "../db/newsletter";
import { closeNewsletterSendsDbs, createDeliveryStore, openNewsletterSendsWriter, subscriberKey } from "../db/newsletter-sends";
import { clearReadOnlyHandles } from "../db/read-only";
import { runCheck } from "./check";
import { LIST_STALE_MS } from "./deliver";

const NOW = new Date("2026-12-05T08:00:00.000Z");
const HOUR = 3_600_000;
const MIN = 60_000;
const LABEL = "2026-W49-5";

let root: string;
let out: string[];
let err: string[];

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "nl-check-"));
  out = [];
  err = [];
});
afterEach(() => {
  closeNewsletterDbs();
  closeEditionsDbs();
  closeNewsletterSendsDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

const ask = () => runCheck({ env: { AI_DIGEST_ROOT: root }, root, now: () => NOW, out: (l) => out.push(l), err: (l) => err.push(l) });
const edition = (sentAgoMs: number) => {
  const s = createEditionStore(openEditionsWriter(root));
  s.saveBuilt(LABEL, `digest/${LABEL}.md`, NOW);
  s.markSent(LABEL, new Date(NOW.getTime() - sentAgoMs));
};
const subscribe = (n: string, confirmedAt: Date) => {
  const db = openNewsletterWriter({ AI_DIGEST_ROOT: root });
  const r = recordSignup(db, `zzsub-${n}@reader.invalid`, confirmedAt);
  if (r.kind !== "mail") throw new Error("seed");
  confirm(db, r.confirmToken, confirmedAt);
  return r.unsubscribeToken;
};
const delivered = (token: string, state: "started" | "sent" | "rejected" = "sent") => {
  const st = createDeliveryStore(openNewsletterSendsWriter(root));
  st.begin(LABEL, subscriberKey(token), NOW);
  if (state === "sent") st.markSent(LABEL, subscriberKey(token), NOW);
  if (state === "rejected") st.markRejected(LABEL, subscriberKey(token), 550, NOW);
};
const garbage = (file: string) => {
  mkdirSync(join(root, "data"), { recursive: true });
  writeFileSync(join(root, "data", file), "this is not a database file at all".repeat(40));
};

describe("newsletter check", () => {
  it("no sent edition: skipped no_edition, exit 0", () => {
    expect(ask()).toBe(0);
    expect(out).toEqual(["newsletter: check edition=none confirmed=0 rows=0 result=skipped reason=no_edition"]);
  });

  it("an edition older than the list window: skipped stale", () => {
    edition(LIST_STALE_MS + MIN);
    expect(ask()).toBe(0);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=0 rows=0 result=skipped reason=stale`]);
  });

  it("an edition confirmed 1 h ago after a send started 40 h ago is missing, not stale (OB-433)", () => {
    edition(HOUR);
    openEditionsWriter(root).prepare("UPDATE editions SET send_started_at = ? WHERE label = ?").run(new Date(NOW.getTime() - 40 * HOUR).toISOString(), LABEL);
    subscribe("a", new Date(NOW.getTime() - 48 * HOUR));
    expect(ask()).toBe(1);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=1 rows=0 result=missing`]);
  });

  it("no newsletter store: skipped no_store", () => {
    edition(HOUR);
    expect(ask()).toBe(0);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=0 rows=0 result=skipped reason=no_store`]);
  });

  it("a subscriber who confirmed only after the edition's sent_at is not counted", () => {
    edition(HOUR);
    subscribe("late", new Date(NOW.getTime() - 10 * MIN));
    expect(ask()).toBe(0);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=0 rows=0 result=skipped reason=no_subscribers`]);
  });

  it("every expected subscriber has a row: ok, exit 0", () => {
    edition(HOUR);
    const t = subscribe("a", new Date(NOW.getTime() - 3 * HOUR));
    const u = subscribe("b", new Date(NOW.getTime() - 3 * HOUR));
    delivered(t, "sent");
    delivered(u, "sent");
    expect(ask()).toBe(0);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=2 rows=2 result=ok`]);
  });

  it("one sent and one rejected row: ok (a refusal is a finished delivery)", () => {
    edition(HOUR);
    delivered(subscribe("a", new Date(NOW.getTime() - 3 * HOUR)), "sent");
    delivered(subscribe("b", new Date(NOW.getTime() - 3 * HOUR)), "rejected");
    expect(ask()).toBe(0);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=2 rows=2 result=ok`]);
  });

  it("two expected but one row: partial reason=left, exit 1 (OB-434)", () => {
    edition(HOUR);
    delivered(subscribe("a", new Date(NOW.getTime() - 3 * HOUR)), "sent");
    subscribe("b", new Date(NOW.getTime() - 3 * HOUR));
    expect(ask()).toBe(1);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=2 rows=1 result=partial reason=left`]);
  });

  it("every expected subscriber has a row but one is still started: partial reason=started, exit 1", () => {
    edition(HOUR);
    delivered(subscribe("a", new Date(NOW.getTime() - 3 * HOUR)), "sent");
    delivered(subscribe("b", new Date(NOW.getTime() - 3 * HOUR)), "started");
    expect(ask()).toBe(1);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=2 rows=2 result=partial reason=started`]);
  });

  it("a row of someone unsubscribed since does not stand in for a missing one: partial reason=left", () => {
    edition(HOUR);
    delivered(subscribe("a", new Date(NOW.getTime() - 3 * HOUR)), "sent");
    subscribe("b", new Date(NOW.getTime() - 3 * HOUR));
    const gone = subscribe("gone", new Date(NOW.getTime() - 3 * HOUR));
    delivered(gone, "sent");
    unsubscribe(openNewsletterWriter({ AI_DIGEST_ROOT: root }), gone);
    expect(ask()).toBe(1);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=2 rows=2 result=partial reason=left`]);
  });

  it("a subscriber confirmed after sent_at without a row and an unsubscribed one with a row: ok", () => {
    edition(HOUR);
    delivered(subscribe("a", new Date(NOW.getTime() - 3 * HOUR)), "sent");
    subscribe("late", new Date(NOW.getTime() - 10 * MIN));
    expect(ask()).toBe(0);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=1 rows=1 result=ok`]);
  });

  it("confirmed subscribers and no delivery rows: missing, exit 1", () => {
    edition(HOUR);
    subscribe("a", new Date(NOW.getTime() - 3 * HOUR));
    expect(ask()).toBe(1);
    expect(out).toEqual([`newsletter: check edition=${LABEL} confirmed=1 rows=0 result=missing`]);
  });

  it("every printed result line matches the wrapper's ERE and carries no address or token", () => {
    edition(HOUR);
    const t = subscribe("a", new Date(NOW.getTime() - 3 * HOUR));
    ask();
    expect(new RegExp(NEWSLETTER_CHECK_ERE).test(out[0]!)).toBe(true);
    out.length = 0;
    subscribe("b", new Date(NOW.getTime() - 3 * HOUR));
    delivered(t, "sent");
    ask();
    expect(out[0]).toContain("result=partial");
    expect(new RegExp(NEWSLETTER_CHECK_ERE).test(out[0]!)).toBe(true);
    expect(out.join("\n") + err.join("\n")).not.toMatch(/@|zzsub|[0-9a-f]{32}/);
  });

  it.each([
    ["editions.db", "editions"],
    ["newsletter.db", "newsletter"],
    ["newsletter-sends.db", "sends"],
  ])("an unreadable %s: stderr store=… db=%s, exit 2, no result line", (file, word) => {
    edition(HOUR);
    subscribe("a", new Date(NOW.getTime() - 3 * HOUR));
    closeEditionsDbs();
    closeNewsletterDbs();
    if (file === "newsletter-sends.db") garbage(file);
    else {
      rmSync(join(root, "data", file), { force: true });
      rmSync(join(root, "data", `${file}-wal`), { force: true });
      rmSync(join(root, "data", `${file}-shm`), { force: true });
      garbage(file);
    }
    expect(ask()).toBe(2);
    expect(out).toEqual([]);
    expect(err).toHaveLength(1);
    expect(err[0]).toMatch(new RegExp(`^newsletter: check store=(busy|unavailable) db=${word}( \\| [A-Z_]+)?$`));
  });
});
