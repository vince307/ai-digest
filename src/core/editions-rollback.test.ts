// The rollback proof (two-weekly-editions, research § 3): the new commands write a temp root, then the PREVIOUS image's
// week-keyed decisions run over the same root. They are the `3d0a8d8` `runBuildDigest` / `runSend` sequence re-stated with
// the same store symbols: closed on `sentAt`/`sendStartedAt`, else `saveDigest` + `claim(eligible.ready)`;
// `beginSend(week, at, "auto")`. The mail is a fake transport object (no network, no SMTP host at all).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDigestStore } from "./db/digests";
import { closeEditionsDbs, editionsMigrationsDir, openEditionsWriter } from "./db/editions";
import { createItemStore } from "./db/items";
import { openDatabase, type Db } from "./db/open";
import { createSummaryStore } from "./db/summaries";
import { createTranscriptStore } from "./db/transcripts";
import { renderDigest } from "./digest/render";
import { isoWeek } from "./digest/week";
import { writeFileAtomic } from "./fs-atomic";
import { composeDigestMail } from "./mail/compose";
import type { MailTransport } from "./mail/smtp";
import { runBuildDigest } from "./run-build-digest";
import { runSend } from "./run-send";
import { faultyDb } from "./test-fault-db";

const MON = new Date("2026-11-09T05:00:00Z"); // 2026-W46
const TUE = new Date("2026-11-10T05:00:00Z");
const WED = new Date("2026-11-11T05:00:00Z");
const FRI = new Date("2026-11-13T05:00:00Z");
const NEXT_FRI = new Date("2026-11-20T05:00:00Z"); // 2026-W47
const at = (d: Date, h: number) => new Date(d.getTime() + h * 3_600_000);

let root: string;
const roots: string[] = [];
const newRoot = () => {
  const r = mkdtempSync(join(tmpdir(), "aidigest-rollback-"));
  roots.push(r);
  return r;
};
beforeEach(() => {
  root = newRoot();
});
afterEach(() => {
  closeEditionsDbs();
  for (const r of roots.splice(0)) rmSync(r, { recursive: true, force: true });
});

const V = (n: number) => `vid${String(n).padStart(8, "0")}`;
function withDb<T>(r: string, fn: (db: Db) => T): T {
  const db = openDatabase(join(r, "data", "ai-digest.db"));
  try {
    return fn(db);
  } finally {
    db.close();
  }
}
function ready(n: number, r = root): void {
  withDb(r, (db) => {
    createItemStore(db).insertItem({
      id: V(n), sourceId: "UC1", title: `Film ${n}`, url: `https://www.youtube.com/watch?v=${V(n)}`,
      publishedAt: "2026-11-05T10:00:00Z", seenAt: "2026-11-06T06:00:00Z", kind: "video",
      durationSec: 600, audioLanguage: null, filterStatus: "accepted",
    });
    createTranscriptStore(db).recordAttempt(V(n), { status: "ok", mechanism: "primary", language: "en", trackKind: "manual", text: "hello", chars: 5 }, "2026-11-10T00:00:00Z");
    createSummaryStore(db).save({
      itemId: V(n),
      summary: { tldr: "Krótko.", whats_new: ["Nowość"], for_whom: "Dla devów", verdict: "watch", verdict_reason: "Powód", highlights: [], tags: [] },
      model: "m", promptSha256: "h", inputChars: 1, trimmed: false, usage: null, costUsd: null, createdAt: "2026-11-12T00:00:00Z",
    });
  });
}

// ---- the new image --------------------------------------------------------------------------------------------------

const channels = () => new Map([["UC1", "@Kanał"]]);
function build(now: Date, args: string[] = [], r = root, openEditions?: (root: string) => Db): { code: number; out: string[] } {
  const out: string[] = [];
  const code = runBuildDigest(
    { root: r, openDatabase, now: () => now, channels, writeFile: writeFileAtomic, out: (l) => out.push(l), err: () => {}, ...(openEditions ? { openEditions } : {}) },
    args,
  );
  return { code, out };
}

interface Mail {
  subject: string;
  text: string;
}
type Failure = "none" | "certain" | "lost";
function sendNew(now: Date, args: string[] = [], failure: Failure = "none", r = root, mails: Mail[] = []): Promise<{ code: number; out: string[]; mails: Mail[] }> {
  const out: string[] = [];
  const transport: MailTransport = {
    verify: async () => true,
    sendMail: async (m) => {
      if (failure === "certain") throw Object.assign(new Error("550 no"), { responseCode: 550 });
      if (failure === "lost") throw Object.assign(new Error("timeout"), { code: "ETIMEDOUT" });
      mails.push({ subject: m.subject, text: m.text });
      return { messageId: "<x@y>", response: "250 ok", rejected: [] };
    },
  };
  return runSend(
    {
      root: r,
      env: { SMTP_HOST: "h.invalid", SMTP_PORT: "587", SMTP_USER: "u", SMTP_PASS: "p", MAIL_FROM: "f@x.invalid", MAIL_TO: "t@x.invalid" },
      openDatabase, now: () => now, readFile: (p) => readFileSync(p, "utf8"), transport: () => transport,
      out: (l) => out.push(l), err: () => {},
    },
    args,
  ).then((code) => ({ code, out, mails }));
}

// ---- the previous image (3d0a8d8), driven through the unchanged week store -----------------------------------------

function prevBuild(now: Date, r = root): "closed" | "built" {
  const db = openDatabase(join(r, "data", "ai-digest.db"));
  try {
    const store = createDigestStore(db);
    const week = isoWeek(now);
    const relPath = `digest/${week.label}.md`;
    return db
      .transaction(() => {
        const existing = store.digest(week.label);
        if (existing && (existing.sentAt != null || existing.sendStartedAt != null)) return "closed" as const;
        const eligible = store.eligible(now);
        store.saveDigest(week.label, relPath, now);
        store.claim(week.label, eligible.ready, now);
        const { text } = renderDigest({ week: week.week, buildDate: now, entries: store.entries(week.label), labels: channels(), sources: [] });
        mkdirSync(join(r, "digest"), { recursive: true });
        writeFileAtomic(join(r, relPath), text);
        return "built" as const;
      })
      .immediate();
  } finally {
    db.close();
  }
}
function prevSend(now: Date, r = root): { state: "fresh" | "sent" | "uncertain" | "missing"; mail?: Mail } {
  const db = openDatabase(join(r, "data", "ai-digest.db"));
  try {
    const store = createDigestStore(db);
    const week = isoWeek(now).label;
    const begun = store.beginSend(week, now, "auto");
    if (begun.state !== "fresh") return { state: begun.state };
    const row = store.digest(week)!;
    const mail = composeDigestMail({ week, markdown: readFileSync(join(r, row.path), "utf8") });
    store.markSent(week, now);
    return { state: "fresh", mail: { subject: mail.subject, text: mail.text } };
  } finally {
    db.close();
  }
}

const films = (text: string) => [...text.matchAll(/### \[Film (\d+)\]/g)].map((m) => Number(m[1]));
const claims = () => withDb(root, (db) => (db.prepare("SELECT item_id, week FROM digest_items ORDER BY item_id").all() as { item_id: string; week: string }[]));

describe("rollback: the previous image on a root the new code wrote", () => {
  it("Tuesday sent: the previous Friday is already sent; Wed-Fri items wait for the next week's claim", async () => {
    ready(1);
    build(TUE, ["--tuesday"]);
    const sent = await sendNew(at(TUE, 1), ["--tuesday"]);
    expect(films(sent.mails[0]!.text)).toEqual([1]);
    ready(2);
    expect(prevBuild(FRI)).toBe("closed");
    expect(prevSend(FRI).state).toBe("sent");
    expect(claims()).toEqual([{ item_id: V(1), week: "2026-W46" }]);
    expect(prevBuild(NEXT_FRI)).toBe("built");
    expect(claims()).toEqual([{ item_id: V(1), week: "2026-W46" }, { item_id: V(2), week: "2026-W47" }]);
    const next = prevSend(NEXT_FRI);
    expect(films(next.mail!.text)).toEqual([2]);
  });

  it("Tuesday send failed certainly: the previous Friday sends the cumulative week, Tuesday's items exactly once", async () => {
    ready(1);
    build(TUE, ["--tuesday"]);
    expect((await sendNew(at(TUE, 1), ["--tuesday"], "certain")).code).toBe(1);
    ready(2);
    expect(prevBuild(FRI)).toBe("built");
    const friday = prevSend(FRI);
    expect(friday.state).toBe("fresh");
    expect(films(friday.mail!.text).sort()).toEqual([1, 2]);
  });

  it("Tuesday send uncertain: the previous image says uncertain and builds nothing", async () => {
    ready(1);
    build(TUE, ["--tuesday"]);
    expect((await sendNew(at(TUE, 1), ["--tuesday"], "lost")).code).toBe(1);
    ready(2);
    expect(prevBuild(FRI)).toBe("closed");
    expect(prevSend(FRI).state).toBe("uncertain");
    expect(claims()).toEqual([{ item_id: V(1), week: "2026-W46" }]);
  });

  it("roll forward after the previous image built and sent the week: nothing is re-sent and the next edition proceeds", async () => {
    ready(1);
    build(TUE, ["--tuesday"]);
    await sendNew(at(TUE, 1), ["--tuesday"], "certain");
    ready(2);
    prevBuild(FRI);
    const old = prevSend(at(FRI, 1));
    expect(films(old.mail!.text).sort()).toEqual([1, 2]);
    // the new image again
    const b = build(FRI);
    expect(b.out).toEqual(["build-digest: week=2026-W46 edition=2026-W46-5 already sent; nothing added"]);
    const s = await sendNew(at(FRI, 2));
    expect(s.mails).toEqual([]);
    expect(s.code).toBe(0);
    ready(3);
    expect(build(NEXT_FRI).code).toBe(0);
    const next = await sendNew(at(NEXT_FRI, 1));
    expect(films(next.mails[0]!.text)).toEqual([3]);
  });

  it("editions.db deleted with an unsent edition: its claims go to the new open edition and are sent once", async () => {
    ready(1);
    build(FRI);
    closeEditionsDbs();
    for (const f of ["editions.db", "editions.db-wal", "editions.db-shm"]) rmSync(join(root, "data", f), { force: true });
    ready(2);
    build(at(FRI, 2));
    const s = await sendNew(at(FRI, 3));
    expect(films(s.mails[0]!.text).sort()).toEqual([1, 2]);
    expect((await sendNew(at(FRI, 4))).mails).toEqual([]);
  });

  it("editions.db deleted after a sent Tuesday: the week row stands for the week, nothing is re-sent, items go to next week", async () => {
    ready(1);
    build(TUE, ["--tuesday"]);
    await sendNew(at(TUE, 1), ["--tuesday"]);
    closeEditionsDbs();
    for (const f of ["editions.db", "editions.db-wal", "editions.db-shm"]) rmSync(join(root, "data", f), { force: true });
    ready(2);
    // The week row still stands for the week, but the surviving Tuesday file now names the loss (audit-m3-fixes OB-376).
    const b = build(FRI);
    expect(b.out).toEqual(["build-digest: week=2026-W46 edition=2026-W46-5 already sent; nothing added by=week orphaned=1"]);
    expect(b.code).toBe(1);
    const s = await sendNew(at(FRI, 1));
    expect(s.mails).toEqual([]);
    expect(s.code).toBe(1);
    build(NEXT_FRI);
    expect(films((await sendNew(at(NEXT_FRI, 1))).mails[0]!.text)).toEqual([2]);
  });

  it("an explicit resend of Tuesday keeps an earlier-built Friday edition fresh and it is sent on Friday (the F3 mirror clause)", async () => {
    ready(1);
    build(MON); // a manual build on Monday: Friday edition
    ready(2);
    build(TUE, ["--tuesday"]);
    expect(films((await sendNew(at(TUE, 1), ["--tuesday"])).mails[0]!.text)).toEqual([2]);
    await sendNew(at(TUE, 3), ["2026-W46-2"]);
    const fri = await sendNew(at(FRI, 1));
    expect(fri.mails).toHaveLength(1);
    expect(films(fri.mails[0]!.text)).toEqual([1]);
  });

  it("Tuesday timer off: a Wednesday manual build and the Friday run mail once, byte-equal to the previous image's sequence", async () => {
    const twin = newRoot();
    for (const r of [root, twin]) ready(1, r);
    build(WED);
    prevBuild(WED, twin);
    for (const r of [root, twin]) ready(2, r);
    build(FRI);
    prevBuild(FRI, twin);
    const mine = await sendNew(at(FRI, 1));
    const theirs = prevSend(at(FRI, 1), twin);
    expect(mine.mails).toHaveLength(1);
    expect(mine.mails[0]).toEqual(theirs.mail);
    expect(mine.mails[0]!.subject).toBe("AI Digest W46 — 2 warto obejrzeć");
    expect(films(mine.mails[0]!.text).sort()).toEqual([1, 2]);
    expect(readFileSync(join(root, "digest", "2026-W46.md"), "utf8")).toBe(readFileSync(join(twin, "digest", "2026-W46.md"), "utf8"));
  });

  it("an editions.db fault at build leaves ai-digest.db unclaimed, so the previous image claims the items once", () => {
    ready(1);
    const r = build(FRI, [], root, (rt) => faultyDb(openEditionsWriter(rt), (sql) => (/INSERT INTO editions/.test(sql) ? new Error("boom") : undefined)));
    expect(r.code).toBe(2);
    expect(claims()).toEqual([]);
    expect(existsSync(join(root, "digest", "2026-W46.md"))).toBe(true); // residue only; the claim is the truth
    expect(prevBuild(FRI)).toBe("built");
    expect(claims()).toEqual([{ item_id: V(1), week: "2026-W46" }]);
  });

  it("an editions.db fault part-way through a Tuesday build leaves no edition behind, so Friday mails each item once (impl-review)", async () => {
    ready(1);
    ready(2);
    const r = build(TUE, ["--tuesday"], root, (rt) =>
      faultyDb(openEditionsWriter(rt), (sql, call) => (/INSERT INTO edition_items/.test(sql) && call === 2 ? new Error("boom") : undefined)),
    );
    expect(r.code).toBe(2);
    expect(claims()).toEqual([]);
    closeEditionsDbs();
    const edb = openDatabase(join(root, "data", "editions.db"), editionsMigrationsDir);
    try {
      expect(edb.prepare("SELECT label FROM editions").all()).toEqual([]);
    } finally {
      edb.close();
    }
    expect(build(FRI).code).toBe(0);
    const fri = await sendNew(at(FRI, 1));
    expect(fri.mails.flatMap((m) => films(m.text)).sort()).toEqual([1, 2]);
  });
});
