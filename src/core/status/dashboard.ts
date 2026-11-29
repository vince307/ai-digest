import { loadSourcesList } from "./sources-list";
import { createDigestStore, heldTotal, sendState, type DigestSendState } from "../db/digests";
import { engineMigrationsDir } from "../db/open";
import { readOnlyHandle, withReadPass, type OpenFailure, type ReadOnlyDeps } from "../db/read-only";
import { createEditionStore, withEditionsRead } from "../db/editions";
import { editionSendState, type Slot } from "../digest/edition";
import { createSourceHealthStore } from "../db/source-health";
import { createSummaryStore } from "../db/summaries";
import { createTranscriptStore } from "../db/transcripts";
import { engineDbPath } from "../paths";
import { portalLog, type LogDeps } from "../portal/log";
import { postsDeferred } from "../summarise/batch";
import { blogLabel } from "../summarise/blog-label";
import { engineRoot } from "./engine-root";
import { digestCounts, readyEntryVerdict } from "./verdict";

export type SourceStateWord = "ok" | "failed" | "empty" | "never";

export interface SourceState {
  /** The key as in `sources.yaml` (handle or feed URL). */
  source: string;
  label: string;
  kind: "youtube" | "blog";
  state: SourceStateWord;
  since: string | null;
  lastCheckedAt: string | null;
  lastOkAt: string | null;
  reason: string | null;
}

/** One source's state word and detail from its `source_health` row (`undefined`: never checked). */
export function toSourceState(
  h: ReturnType<ReturnType<typeof createSourceHealthStore>["list"]>[number] | undefined,
  source: string,
  kind: "youtube" | "blog",
  label: string,
): SourceState {
  return {
    source,
    label,
    kind,
    state: h === undefined ? "never" : (h.problem ?? "ok"),
    since: h?.problemSince ?? null,
    lastCheckedAt: h?.lastCheckedAt ?? null,
    lastOkAt: h?.lastOkAt ?? null,
    reason: h?.lastReason ?? null,
  };
}

export interface EngineStatus {
  state: "ok";
  sources: SourceState[];
  waiting: {
    videos: number;
    exhausted: number;
    forSummary: number;
    noTranscript: number;
    posts: number;
    postsExhausted: number;
    postsDeferred: number;
  };
  /** What the next digest would hold; `withoutVerdict` is held plus no-transcript entries, `total` the sum. */
  counts: { watch: number; skim: number; skip: number; withoutVerdict: number; total: number; invalid: number };
  held: { total: number; oldest: string | null };
  /** `edition`/`slot` are null for a legacy week row (no editions store, or it could not be read). */
  lastDigest: {
    week: string;
    edition: string | null;
    slot: Slot | null;
    builtAt: string;
    sentAt: string | null;
    send: DigestSendState;
  } | null;
  /** True when `editions.db` holds a Tuesday-slot edition: the schedule then announces Tuesday. */
  tuesday: boolean;
}

export type EngineStatusResult = EngineStatus | { state: "busy" } | { state: "unavailable"; reason: string };

export interface StatusDeps extends ReadOnlyDeps {
  log?: LogDeps;
}

function report(result: { state: "busy" | "unavailable"; reason: string }, deps: StatusDeps): void {
  portalLog(`engine_db=${result.state} code=${result.reason}`, {}, deps.log);
}

/**
 * Everything the dashboard renders, from the engine's own store calls (never a second copy of a rule) in one
 * synchronous read pass over a read-only handle. Never throws.
 */
export function readEngineStatus(
  env: Record<string, string | undefined>,
  now: Date,
  deps: StatusDeps = {},
): EngineStatusResult {
  const root = engineRoot(env);
  if (root === null) return { state: "unavailable", reason: "not_configured" };
  const fail = (f: OpenFailure): EngineStatusResult => {
    const reason = f.code;
    report({ state: f.state, reason }, deps);
    return f.state === "busy" ? { state: "busy" } : { state: "unavailable", reason };
  };
  const loaded = loadSourcesList(root, { quiet: true });
  if (!loaded.ok) {
    report({ state: "unavailable", reason: loaded.reason }, deps);
    return { state: "unavailable", reason: loaded.reason };
  }
  const yaml = loaded.sources;
  // Editions come first, from their own read-only store: absent, busy or unreadable falls back to the week row.
  const editions = withEditionsRead(env, (edb) => {
    const store = createEditionStore(edb);
    const latest = store.latest();
    return { latest, weekEditions: latest ? store.editionsOfWeek(latest.week) : [], tuesday: store.hasTuesday() };
  });
  const handle = readOnlyHandle(engineDbPath(root), engineMigrationsDir, { env, ...deps });
  if (!handle.ok) return fail(handle);
  const pass = withReadPass(handle, (db): EngineStatus => {
    const transcripts = createTranscriptStore(db);
    const summaries = createSummaryStore(db);
    const digests = createDigestStore(db);
    const health = new Map(
      createSourceHealthStore(db)
        .list()
        .map((r) => [r.source, r]),
    );
    const sourceState = (source: string, kind: "youtube" | "blog", label: string): SourceState =>
      toSourceState(health.get(source), source, kind, label);
    const waitingPosts = summaries.waitingPosts().length;
    const eligible = digests.eligible(now);
    const counts = {
      ...digestCounts(eligible, (r) => readyEntryVerdict(r, (id) => summaries.get(id)?.summary)),
      invalid: eligible.invalid.length,
    };
    const latest = digests.latest();
    const edition = editions.ok ? editions.value.latest : undefined;
    let lastDigest: EngineStatus["lastDigest"] = null;
    if (edition) {
      const week = digests.digest(edition.week);
      const state = editionSendState(edition, week, editions.ok ? editions.value.weekEditions : []);
      const send: DigestSendState =
        state === "sent"
          ? { kind: "sent", at: edition.sentAt ?? week?.sentAt ?? edition.builtAt }
          : state === "uncertain"
            ? { kind: "uncertain", startedAt: edition.sendStartedAt ?? week?.sendStartedAt ?? edition.builtAt }
            : { kind: "unsent" };
      lastDigest = {
        week: edition.week,
        edition: edition.label,
        slot: edition.slot,
        builtAt: edition.builtAt,
        sentAt: send.kind === "sent" ? send.at : null,
        send,
      };
    } else if (latest) {
      lastDigest = { week: latest.week, edition: null, slot: null, builtAt: latest.builtAt, sentAt: latest.sentAt, send: sendState(latest) };
    }
    return {
      state: "ok",
      sources: [
        ...yaml.youtube.map((c) => sourceState(c.handle, "youtube", c.handle)),
        ...yaml.blogs.map((b) => sourceState(b.url, "blog", blogLabel(b.url))),
      ],
      waiting: {
        videos: transcripts.waitingVideos(now).length,
        exhausted: transcripts.countExhausted(),
        forSummary: summaries.waitingForSummary().length,
        noTranscript: summaries.countNoTranscript(),
        posts: waitingPosts,
        postsExhausted: summaries.countPostsExhausted(),
        postsDeferred: postsDeferred(waitingPosts),
      },
      counts,
      held: { total: heldTotal(eligible.held), oldest: eligible.oldestHeld },
      lastDigest,
      tuesday: editions.ok && editions.value.tuesday,
    };
  }, { log: deps.log });
  if (!pass.ok) return fail(pass);
  return pass.value;
}
