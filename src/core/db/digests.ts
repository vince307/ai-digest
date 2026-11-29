import { summarySchema, type Summary, type Verdict } from "../summarise/schema";
import type { Db } from "./open";
import { ATTEMPT_LIMIT } from "./attempts";
import { NO_CAPTIONS_WINDOW_MS } from "./transcripts";

export type Section = "summary" | "no_transcript" | "post";
export type HeldReason = "pending" | "no_row" | "blocked" | "error" | "no_captions_young" | "no_summary";

export interface DigestEntry {
  id: string;
  title: string;
  url: string;
  publishedAt: string;
  durationSec: number | null;
  sourceId: string;
  section: Section;
  verdict: Verdict | null;
  summary: { ok: true; summary: Summary } | { ok: false; reason: string } | null;
  /** True when the summary stage is exhausted (no summary, failure row at the attempt limit). */
  summaryFailed: boolean;
  /** For posts: whether the stored text is the whole post; `null` for videos. */
  textComplete: boolean | null;
}

export interface DigestStore {
  /** Accepted videos and posts that are ready and not yet claimed by any digest. Membership is the claim, never a timestamp. */
  eligible(now: Date): {
    ready: { id: string; section: Section }[];
    invalid: { id: string; reason: string }[];
    held: Record<HeldReason, number>;
    /** Publication date of the oldest held item (either kind), or null when nothing is held. */
    oldestHeld: string | null;
  };
  /** Inserts the digest row for a week, or moves `built_at` only. */
  saveDigest(week: string, path: string, now: Date): void;
  /** Claims items into a week; claiming an item that is already claimed throws. */
  claim(week: string, items: { id: string; section: Section }[], now: Date): void;
  entries(week: string): DigestEntry[];
  /** Latest `built_at` among digests of weeks before `week`, or null. */
  previousBuiltAt(week: string): string | null;
  /** The digest row of a week with both send markers, or undefined. */
  digest(week: string): DigestRow | undefined;
  /** Marks a send as started; see `BeginSendResult`. */
  beginSend(week: string, at: Date, mode: "auto" | "explicit"): BeginSendResult;
  /** Records a confirmed delivery. */
  markSent(week: string, at: Date): void;
  /** Writes a previous `send_started_at` back after a certain failure. */
  restoreSendStarted(week: string, previous: string | null): void;
  /** The digest with the latest week label (both send markers and `built_at`), or undefined. */
  latest(): (DigestRow & { builtAt: string }) | undefined;
  /** Weeks earlier than `week` that were never sent, ascending, each with its send marker. */
  unsentOlder(week: string): { week: string }[];
}

export interface DigestRow {
  week: string;
  path: string;
  sentAt: string | null;
  sendStartedAt: string | null;
}

/** Where a digest row stands: the one reading of the two send markers (CLI `check-sent` and the portal). */
export type DigestSendState =
  | { kind: "not_built" }
  | { kind: "sent"; at: string }
  | { kind: "uncertain"; startedAt: string }
  | { kind: "unsent" };

export function sendState(row: DigestRow | undefined): DigestSendState {
  if (!row) return { kind: "not_built" };
  if (row.sentAt != null) return { kind: "sent", at: row.sentAt };
  if (row.sendStartedAt != null) return { kind: "uncertain", startedAt: row.sendStartedAt };
  return { kind: "unsent" };
}

/** Total of the held counts of `eligible().held`. */
export function heldTotal(held: Record<HeldReason, number>): number {
  return Object.values(held).reduce((a, b) => a + b, 0);
}

export type SendState = "fresh" | "sent" | "uncertain" | "missing";
export interface BeginSendResult {
  state: SendState;
  /** The `send_started_at` the week had before this call. */
  previous: string | null;
}

export type Validated = { ok: true; summary: Summary } | { ok: false; reason: string };

/** Parses and validates a stored summary JSON; the one reading used by the digest, the list and the detail. */
export function validateSummary(json: string): Validated {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, reason: "summary is not valid JSON" };
  }
  const r = summarySchema.safeParse(parsed);
  if (r.success) return { ok: true, summary: r.data };
  const issue = r.error.issues[0];
  return { ok: false, reason: `summary fails schema at ${issue?.path.join(".") || "<root>"}: ${issue?.message ?? "invalid"}` };
}

/** What a terminal or ready item rests on: a valid summary, a terminal transcript, or an exhausted summary stage. */
export type ReadyCause = "summary" | "transcript" | "summary_failed";

/** The state of one candidate item for the next digest (the one rule of eligibility). */
export type ItemClass =
  | { kind: "ready"; section: Section; cause: ReadyCause }
  | { kind: "invalid"; reason: string }
  | { kind: "held"; reason: HeldReason };

export interface VideoStateRow {
  id: string;
  publishedAt: string;
  tStatus: string | null;
  tAttempts: number | null;
  sAttempts: number | null;
  json: string | null;
  filterStatus: string;
  /** 1 when the video was published after `now - NO_CAPTIONS_WINDOW_MS` (SQL `julianday` comparison). */
  ncYoung: 0 | 1;
}

export interface PostStateRow {
  id: string;
  publishedAt: string;
  hasText: string | null;
  sAttempts: number | null;
  json: string | null;
}

/** Classifies an accepted or pending video that no digest has claimed. Pure: no clock, no SQL. */
export function classifyVideo(r: VideoStateRow): ItemClass {
  if (r.filterStatus === "pending") return { kind: "held", reason: "pending" };
  if (r.json != null) {
    const v = validateSummary(r.json);
    if (v.ok) return { kind: "ready", section: "summary", cause: "summary" };
    // Retries spent: listed once as a failed summary instead of blocking every build.
    return (r.sAttempts ?? 0) >= ATTEMPT_LIMIT
      ? { kind: "ready", section: "no_transcript", cause: "summary_failed" }
      : { kind: "invalid", reason: v.reason };
  }
  if (r.tStatus === "unavailable" || r.tStatus === "age_restricted") {
    return { kind: "ready", section: "no_transcript", cause: "transcript" };
  }
  if (r.tStatus === "no_captions") {
    return r.ncYoung === 1
      ? { kind: "held", reason: "no_captions_young" }
      : { kind: "ready", section: "no_transcript", cause: "transcript" };
  }
  if (r.tStatus === "ok") {
    return (r.sAttempts ?? 0) >= ATTEMPT_LIMIT
      ? { kind: "ready", section: "no_transcript", cause: "summary_failed" }
      : { kind: "held", reason: "no_summary" };
  }
  if (r.tStatus === "blocked" || r.tStatus === "error") {
    return (r.tAttempts ?? 0) >= ATTEMPT_LIMIT
      ? { kind: "ready", section: "no_transcript", cause: "transcript" }
      : { kind: "held", reason: r.tStatus };
  }
  return { kind: "held", reason: "no_row" };
}

/** Classifies an accepted post that no digest has claimed. Pure: no clock, no SQL. */
export function classifyPost(r: PostStateRow): ItemClass {
  if (r.json != null) {
    const v = validateSummary(r.json);
    if (v.ok) return { kind: "ready", section: "post", cause: "summary" };
    return (r.sAttempts ?? 0) >= ATTEMPT_LIMIT
      ? { kind: "ready", section: "post", cause: "summary_failed" }
      : { kind: "invalid", reason: v.reason };
  }
  if (r.hasText == null) return { kind: "held", reason: "no_row" };
  if ((r.sAttempts ?? 0) >= ATTEMPT_LIMIT) return { kind: "ready", section: "post", cause: "summary_failed" };
  return { kind: "held", reason: "no_summary" };
}

export function createDigestStore(db: Db): DigestStore {
  const candidates = db.prepare(
    `SELECT i.id, i.published_at AS publishedAt, i.filter_status AS filterStatus, t.status AS tStatus, t.attempts AS tAttempts, f.attempts AS sAttempts, s.json,
            (julianday(i.published_at) > julianday(@cutoff)) AS ncYoung
     FROM items i
     LEFT JOIN transcripts t ON t.item_id = i.id
     LEFT JOIN summaries s ON s.item_id = i.id
     LEFT JOIN summary_failures f ON f.item_id = i.id
     WHERE i.kind = 'video' AND i.filter_status IN ('pending', 'accepted')
       AND NOT EXISTS (SELECT 1 FROM digest_items d WHERE d.item_id = i.id)
     ORDER BY i.published_at, i.id`,
  );
  const postCandidates = db.prepare(
    `SELECT i.id, i.published_at AS publishedAt, p.item_id AS hasText, f.attempts AS sAttempts, s.json
     FROM items i
     LEFT JOIN post_texts p ON p.item_id = i.id
     LEFT JOIN summaries s ON s.item_id = i.id
     LEFT JOIN summary_failures f ON f.item_id = i.id
     WHERE i.kind = 'post' AND i.filter_status = 'accepted'
       AND NOT EXISTS (SELECT 1 FROM digest_items d WHERE d.item_id = i.id)
     ORDER BY i.published_at, i.id`,
  );
  const upsertDigest = db.prepare(
    `INSERT INTO digests (week, path, created_at, built_at) VALUES (@week, @path, @at, @at)
     ON CONFLICT(week) DO UPDATE SET built_at = excluded.built_at`,
  );
  const insertClaim = db.prepare(
    "INSERT INTO digest_items (item_id, week, section, added_at) VALUES (?, ?, ?, ?)",
  );
  const weekEntries = db.prepare(
    `SELECT i.id, i.title, i.url, i.published_at AS publishedAt, i.duration_sec AS durationSec,
            i.source_id AS sourceId, d.section, s.verdict, s.json, p.complete AS textComplete,
            COALESCE(f.attempts, 0) AS attempts
     FROM digest_items d
     JOIN items i ON i.id = d.item_id
     LEFT JOIN post_texts p ON p.item_id = i.id
     LEFT JOIN summaries s ON s.item_id = i.id
     LEFT JOIN summary_failures f ON f.item_id = i.id
     WHERE d.week = ?
     ORDER BY i.published_at, i.id`,
  );

  const selectDigest = db.prepare(
    "SELECT week, path, sent_at AS sentAt, send_started_at AS sendStartedAt FROM digests WHERE week = ?",
  );
  const selectLatest = db.prepare(
    "SELECT week, path, sent_at AS sentAt, send_started_at AS sendStartedAt, built_at AS builtAt FROM digests ORDER BY week DESC LIMIT 1",
  );
  const previousBuilt = db.prepare("SELECT max(built_at) AS built_at FROM digests WHERE week < ?");
  const setStarted = db.prepare("UPDATE digests SET send_started_at = ? WHERE week = ?");
  const setSent = db.prepare("UPDATE digests SET sent_at = ? WHERE week = ?");
  const olderUnsent = db.prepare("SELECT week FROM digests WHERE week < ? AND sent_at IS NULL ORDER BY week");

  return {
    eligible(now) {
      const cutoff = new Date(now.getTime() - NO_CAPTIONS_WINDOW_MS).toISOString();
      const ready: { id: string; section: Section }[] = [];
      const invalid: { id: string; reason: string }[] = [];
      const held: Record<HeldReason, number> = {
        pending: 0,
        no_row: 0,
        blocked: 0,
        error: 0,
        no_captions_young: 0,
        no_summary: 0,
      };
      let oldestHeld: string | null = null;
      const place = (id: string, publishedAt: string, c: ItemClass) => {
        if (c.kind === "ready") ready.push({ id, section: c.section });
        else if (c.kind === "invalid") invalid.push({ id, reason: c.reason });
        else {
          held[c.reason]++;
          if (oldestHeld === null || publishedAt < oldestHeld) oldestHeld = publishedAt;
        }
      };
      for (const r of postCandidates.all() as PostStateRow[]) place(r.id, r.publishedAt, classifyPost(r));
      for (const r of candidates.all({ cutoff }) as VideoStateRow[]) place(r.id, r.publishedAt, classifyVideo(r));
      return { ready, invalid, held, oldestHeld };
    },
    saveDigest(week, path, now) {
      upsertDigest.run({ week, path, at: now.toISOString() });
    },
    claim(week, items, now) {
      const at = now.toISOString();
      for (const it of items) insertClaim.run(it.id, week, it.section, at);
    },
    entries(week) {
      return (weekEntries.all(week) as (Omit<DigestEntry, "summary" | "verdict" | "summaryFailed"> & {
        verdict: Verdict | null;
        json: string | null;
        attempts: number;
        textComplete: number | null;
      })[]).map(({ json, attempts, textComplete, ...rest }) => {
        const validated = json == null ? null : validateSummary(json);
        // Exhausted and still without a readable summary: a failed summary, whatever the row holds.
        // A claim listed under „Bez transkryptu” keeps its failure suffix after a later by-id summary (digest-email-delivery #1).
        const summaryFailed = attempts >= ATTEMPT_LIMIT && (validated == null || !validated.ok || rest.section === "no_transcript");
        return {
          ...rest,
          summary: summaryFailed ? null : validated,
          summaryFailed,
          textComplete: textComplete == null ? null : textComplete === 1,
        };
      });
    },
    previousBuiltAt: (week) => (previousBuilt.get(week) as { built_at: string | null }).built_at,
    latest: () => selectLatest.get() as (DigestRow & { builtAt: string }) | undefined,
    digest(week) {
      return selectDigest.get(week) as DigestRow | undefined;
    },
    beginSend(week, at, mode) {
      const iso = at.toISOString();
      return db.transaction((): BeginSendResult => {
        const row = selectDigest.get(week) as DigestRow | undefined;
        if (!row) return { state: "missing", previous: null };
        const previous = row.sendStartedAt;
        if (mode === "auto") {
          if (row.sentAt != null) return { state: "sent", previous };
          if (previous != null) return { state: "uncertain", previous };
        }
        setStarted.run(iso, week);
        return { state: "fresh", previous };
      }).immediate();
    },
    markSent(week, at) {
      setSent.run(at.toISOString(), week);
    },
    restoreSendStarted(week, previous) {
      setStarted.run(previous, week);
    },
    unsentOlder(week) {
      return (olderUnsent.all(week) as { week: string }[]).map((r) => ({ week: r.week }));
    },
  };
}

/**
 * The week row as the mirror of an edition's send markers, so that the previous image (which knows only weeks) sees the
 * send. A marker is written only when the row has none, or holds this edition's previous own value (an explicit resend).
 */
export interface WeekMirror {
  /** Sets `send_started_at` when it is null or equals `ownPrevious`; returns the value to restore on a certain failure, or `undefined` when nothing was changed. */
  start(week: string, at: Date, ownPrevious: string | null): { restore: string | null } | undefined;
  /** Writes the week row back to the value `start` returned. */
  restoreStart(week: string, restore: string | null): void;
  /** Sets `sent_at` (the same ISO string as the edition's own) when it is null or equals `ownPrevious`. */
  sent(week: string, at: Date, ownPrevious: string | null): void;
}

export function createWeekMirror(db: Db): WeekMirror {
  return {
    start(week, at, ownPrevious) {
      const row = db.prepare("SELECT send_started_at AS s FROM digests WHERE week = ?").get(week) as { s: string | null } | undefined;
      if (!row) return undefined;
      if (row.s !== null && row.s !== ownPrevious) return undefined;
      db.prepare("UPDATE digests SET send_started_at = ? WHERE week = ?").run(at.toISOString(), week);
      return { restore: row.s };
    },
    restoreStart(week, restore) {
      db.prepare("UPDATE digests SET send_started_at = ? WHERE week = ?").run(restore, week);
    },
    sent(week, at, ownPrevious) {
      const row = db.prepare("SELECT sent_at AS s FROM digests WHERE week = ?").get(week) as { s: string | null } | undefined;
      if (!row) return;
      if (row.s !== null && row.s !== ownPrevious) return;
      db.prepare("UPDATE digests SET sent_at = ? WHERE week = ?").run(at.toISOString(), week);
    },
  };
}
