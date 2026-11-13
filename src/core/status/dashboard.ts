import { join } from "node:path";
import { loadSources } from "../config/sources";
import { createDigestStore, heldTotal, sendState, type DigestSendState } from "../db/digests";
import { engineMigrationsDir } from "../db/open";
import { readOnlyHandle, withReadPass, type OpenFailure, type ReadOnlyDeps } from "../db/read-only";
import { createSourceHealthStore } from "../db/source-health";
import { createSummaryStore } from "../db/summaries";
import { createTranscriptStore } from "../db/transcripts";
import { engineDbPath } from "../paths";
import { portalLog, type LogDeps } from "../portal/log";
import { postsDeferred } from "../summarise/batch";
import { blogLabel } from "../summarise/blog-label";
import { engineRoot } from "./engine-root";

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
  lastDigest: { week: string; builtAt: string; sentAt: string | null; send: DigestSendState } | null;
}

export type EngineStatusResult =
  | EngineStatus
  | { state: "busy" }
  | { state: "unavailable"; reason: string };

export interface StatusDeps extends ReadOnlyDeps {
  log?: LogDeps;
}

let lastLogged: string | null = null;

function report(result: { state: "busy" | "unavailable"; reason: string }, deps: StatusDeps): void {
  const line = `engine_db=${result.state} code=${result.reason}`;
  if (lastLogged === line) return;
  lastLogged = line;
  portalLog(line, {}, deps.log);
}

/**
 * Everything the dashboard renders, from the engine's own store calls (never a second copy of a rule) in one
 * synchronous read pass over a read-only handle. Never throws.
 */
export function readEngineStatus(env: Record<string, string | undefined>, now: Date, deps: StatusDeps = {}): EngineStatusResult {
  const root = engineRoot(env);
  if (root === null) return { state: "unavailable", reason: "not_configured" };
  const fail = (f: OpenFailure): EngineStatusResult => {
    const reason = f.code;
    report({ state: f.state, reason }, deps);
    return f.state === "busy" ? { state: "busy" } : { state: "unavailable", reason };
  };
  let yaml: ReturnType<typeof loadSources>;
  try {
    yaml = loadSources(join(root, "sources.yaml"));
  } catch {
    report({ state: "unavailable", reason: "sources" }, deps);
    return { state: "unavailable", reason: "sources" };
  }
  const handle = readOnlyHandle(engineDbPath(root), engineMigrationsDir, { env, ...deps });
  if (!handle.ok) return fail(handle);
  const pass = withReadPass(handle, (db): EngineStatus => {
    const transcripts = createTranscriptStore(db);
    const summaries = createSummaryStore(db);
    const digests = createDigestStore(db);
    const health = new Map(createSourceHealthStore(db).list().map((r) => [r.source, r]));
    const sourceState = (source: string, kind: "youtube" | "blog", label: string): SourceState => {
      const h = health.get(source);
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
    };
    const waitingPosts = summaries.waitingPosts().length;
    const eligible = digests.eligible(now);
    const counts = { watch: 0, skim: 0, skip: 0, withoutVerdict: heldTotal(eligible.held), total: 0, invalid: eligible.invalid.length };
    for (const r of eligible.ready) {
      if (r.section === "no_transcript") {
        counts.withoutVerdict++;
        continue;
      }
      const verdict = summaries.get(r.id)?.summary.verdict;
      if (verdict === undefined) counts.withoutVerdict++;
      else counts[verdict]++;
    }
    counts.total = counts.watch + counts.skim + counts.skip + counts.withoutVerdict;
    const latest = digests.latest();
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
      lastDigest: latest
        ? { week: latest.week, builtAt: latest.builtAt, sentAt: latest.sentAt, send: sendState(latest) }
        : null,
    };
  });
  if (!pass.ok) return fail(pass);
  lastLogged = null;
  return pass.value;
}
