import { join } from "node:path";
import { createTranscriptStore, type TranscriptStore, type WaitingVideo } from "./db/transcripts";
import { ATTEMPT_LIMIT, STUCK_AFTER_MS } from "./db/attempts";
import { openDatabase, type Db } from "./db/open";
import { defaultFallbackDeps, fetchFallback } from "./transcripts/fallback";
import { fetchPrimary } from "./transcripts/primary";
import { runChain } from "./transcripts/chain";
import { proxyReportFromEnv, type ProxyReport } from "./run-probe-transcripts";
import { createPendingFailures } from "./pending-failures";
import { describeError } from "./fatal";
import { sanitizeDetail, VIDEO_ID, type MechanismResult, type TranscriptStatus } from "./transcripts/types";

export interface RunTranscriptsDeps {
  root: string;
  proxy: ProxyReport;
  openDatabase: (path: string) => Db;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  primary: (req: { id: string; audioLanguage: string | null }) => Promise<MechanismResult>;
  fallback: (req: { id: string; lang: string | null }) => Promise<MechanismResult>;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunTranscriptsDeps(root: string): RunTranscriptsDeps {
  const fallbackDeps = defaultFallbackDeps();
  return {
    root,
    proxy: proxyReportFromEnv(process.env, "transcripts"),
    openDatabase,
    now: () => new Date(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    primary: (req) => fetchPrimary(req, { fetch, now: () => Date.now() }),
    fallback: (req) => fetchFallback(req, fallbackDeps),
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const PAUSE_MS = 2000;
const FAILURE_STREAK_LIMIT = 3;
const STATUSES: TranscriptStatus[] = ["ok", "no_captions", "unavailable", "age_restricted", "blocked", "error"];

function line(id: string, row: NonNullable<ReturnType<TranscriptStore["get"]>>): string {
  let s = `video=${id} status=${row.status} mechanism=${row.mechanism ?? "none"} lang=${row.language ?? "-"} chars=${row.chars ?? 0} attempts=${row.attempts}`;
  if (row.detail) s += ` detail="${row.detail}"`;
  return s;
}

/**
 * A blocked/error result is stored without spending an attempt (rule R, `pending-failures.ts`): it is counted
 * when a later video in the same batch passes, never in a stopped batch, never with an id; except a video waiting
 * `STUCK_AFTER_MS` (since collection) or more, whose failure is counted at once (` counted=age`).
 * Exit codes: 0 done (no blocked/error), 1 some video ended blocked/error or the batch stopped, 2 nothing ran. */
export async function runTranscripts(deps: RunTranscriptsDeps, args: string[]): Promise<number> {
  if (args.length > 1 || (args.length === 1 && !VIDEO_ID.test(args[0]))) {
    deps.err("usage: transcripts [<video-id>]");
    return 2;
  }
  let db: Db;
  try {
    db = deps.openDatabase(join(deps.root, "data", "ai-digest.db"));
  } catch (err) {
    deps.err(describeError(err));
    return 2;
  }
  try {
    const store = createTranscriptStore(db);
    if (deps.proxy.warning) deps.err(deps.proxy.warning);
    const attempt = async (video: WaitingVideo, state: { recorded: boolean } = { recorded: false }) => {
      const result = await runChain(video, deps);
      store.recordAttempt(video.id, result, deps.now().toISOString(), { count: !failing(result.status) });
      state.recorded = true;
      return store.get(video.id)!;
    };
    const failing = (s: TranscriptStatus) => s === "blocked" || s === "error";

    if (args.length === 1) {
      const id = args[0];
      const video = store.findVideo(id);
      if (!video) {
        deps.err(`${id}: not an accepted video in the database`);
        return 2;
      }
      let row = store.get(id);
      if (!row || row.status !== "ok") row = await attempt(video);
      deps.err(line(id, row));
      if (row.status === "ok") deps.out(row.text ?? "");
      return failing(row.status) ? 1 : 0;
    }

    const batchStart = deps.now();
    const waiting = store.waitingVideos(batchStart);
    deps.out(`transcripts: ${waiting.length} videos waiting exhausted=${store.countExhausted()} proxy=${deps.proxy.state}`);
    if (waiting.length === 0) {
      deps.out("No videos waiting for a transcript");
      return 0;
    }
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<TranscriptStatus, number>;
    let bad = false;
    let streak = 0;
    const streakCounts = { blocked: 0, error: 0 };
    let degraded = 0; // ok rows the primary mechanism reached only through the watch page
    let exhausted = 0; // videos this batch brought to ATTEMPT_LIMIT
    let uncounted = 0; // failures stored without spending an attempt
    let hadPass = false;
    const pending = createPendingFailures<string>();
    // One video's database error never ends the batch: it is reported and the next id is settled.
    const settle = (ids: string[]) => {
      for (const id of ids) {
        try {
          const n = store.countAttempt(id);
          if (n === undefined) continue;
          deps.out(`video=${id} counted attempts=${n}`);
          if (n >= ATTEMPT_LIMIT) {
            deps.out(`video=${id} exhausted attempts=${n} status=${store.get(id)!.status}`);
            exhausted += 1;
          }
        } catch (e) {
          deps.out(`video=${id} count=failed | ${sanitizeDetail(describeError(e))}`);
        }
      }
    };
    for (const [i, video] of waiting.entries()) {
      if (i > 0) await deps.sleep(PAUSE_MS);
      let status: TranscriptStatus;
      const state = { recorded: false };
      let unrecorded = false;
      let storedBeforeThrow = false; // the catch ran after `attempt()` had stored its row
      // A video waiting >= STUCK_AFTER_MS is counted at once instead of held (it would never leave an outage).
      const aged = batchStart.getTime() - Date.parse(video.waitingSince) >= STUCK_AFTER_MS;
      try {
        const row = await attempt(video, state);
        deps.out(line(video.id, row) + (failing(row.status) ? (aged ? " counted=age" : " counted=pending") : ""));
        status = row.status;
        if (row.status === "ok" && row.detail?.startsWith("innertube ")) degraded += 1;
      } catch (e) {
        // One bad video never ends the batch: report it and go on.
        // Store the failure uncounted (rule R holds it in `pending` below), unless attempt() already stored it.
        const detail = sanitizeDetail(describeError(e));
        let note = "";
        storedBeforeThrow = state.recorded;
        if (!state.recorded) {
          try {
            store.recordAttempt(video.id, { status: "error", detail }, deps.now().toISOString(), { count: false });
          } catch (recordErr) {
            note = ` record=failed | ${sanitizeDetail(describeError(recordErr))}`;
            unrecorded = true;
          }
        }
        deps.out(`video=${video.id} status=error detail="${detail}"${note}${aged && !unrecorded ? " counted=age" : ""}`);
        status = "error";
      }
      counts[status] += 1;
      // A failure whose write failed was never stored: counting it later would spend an attempt on an older row,
      // and it is no pass either (it must not release earlier pending failures). One whose row an earlier
      // `attempt()` already stored is not held: its row exists and the next run decides.
      if (failing(status)) {
        if (!unrecorded && !storedBeforeThrow) {
          if (aged) settle([video.id]);
          else pending.add(video.id);
        }
      } else {
        hadPass = true;
        settle(pending.pass());
      }
      if (failing(status)) bad = true;
      if (status === "blocked" || status === "error") {
        streak += 1;
        streakCounts[status] += 1;
      } else {
        streak = 0;
        streakCounts.blocked = 0;
        streakCounts.error = 0;
      }
      if (streak >= FAILURE_STREAK_LIMIT) {
        deps.out(
          `stopped: ${FAILURE_STREAK_LIMIT} videos failed in a row (blocked=${streakCounts.blocked} error=${streakCounts.error})`,
        );
        bad = true;
        uncounted += pending.drop();
        break;
      }
    }
    const ended = pending.end(hadPass);
    settle(ended.toCount);
    uncounted += ended.dropped;
    deps.out(
      `transcripts: ${STATUSES.map((s) => `${s}=${counts[s]}`).join(" ")} degraded=${degraded} exhausted=${exhausted} uncounted=${uncounted}`,
    );
    return bad ? 1 : 0;
  } finally {
    db.close();
  }
}
