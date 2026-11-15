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

export type EngineStatusResult = EngineStatus | { state: "busy" } | { state: "unavailable"; reason: string };

export interface StatusDeps extends ReadOnlyDeps {
  log?: LogDeps;
}

function report(result: { state: "busy" | "unavailable"; reason: string }, deps: StatusDeps): void {
  portalLog(`engine_db=${result.state} code=${result.reason}`, {}, deps.log);
}

/** `sources_<CODE>` for a failure with a well-formed code (a missing file is `sources_ENOENT`), else `sources_invalid`. */
function sourcesReason(e: unknown): string {
  const { code, syscall } = (e ?? {}) as { code?: unknown; syscall?: unknown };
  // A yaml parser error has a code of its own (`MISSING_CHAR`): only a system call failure names an fs code.
  return typeof syscall === "string" && typeof code === "string" && /^[A-Z][A-Z0-9_]{0,40}$/.test(code) ? `sources_${code}` : "sources_invalid";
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
  let yaml: ReturnType<typeof loadSources>;
  try {
    yaml = loadSources(join(root, "sources.yaml"));
  } catch (e) {
    const reason = sourcesReason(e);
    report({ state: "unavailable", reason }, deps);
    return { state: "unavailable", reason };
  }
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
    const counts = {
      ...digestCounts(eligible, (r) => readyEntryVerdict(r, (id) => summaries.get(id)?.summary)),
      invalid: eligible.invalid.length,
    };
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
  }, { log: deps.log });
  if (!pass.ok) return fail(pass);
  return pass.value;
}
