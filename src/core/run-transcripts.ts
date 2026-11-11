import { join } from "node:path";
import { createTranscriptStore, type TranscriptStore, type WaitingVideo } from "./db/transcripts";
import { openDatabase, type Db } from "./db/open";
import { defaultFallbackDeps, fetchFallback } from "./transcripts/fallback";
import { fetchPrimary } from "./transcripts/primary";
import { runChain } from "./transcripts/chain";
import { proxyReportFromEnv, type ProxyReport } from "./run-probe-transcripts";
import { describeError } from "./fatal";
import { sanitizeDetail, scrubUserinfo, VIDEO_ID, type MechanismResult, type TranscriptStatus } from "./transcripts/types";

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
const BLOCKED_STREAK_LIMIT = 3;
const STATUSES: TranscriptStatus[] = ["ok", "no_captions", "unavailable", "age_restricted", "blocked", "error"];

function line(id: string, row: NonNullable<ReturnType<TranscriptStore["get"]>>): string {
  let s = `video=${id} status=${row.status} mechanism=${row.mechanism ?? "none"} lang=${row.language ?? "-"} chars=${row.chars ?? 0} attempts=${row.attempts}`;
  if (row.detail) s += ` detail="${row.detail}"`;
  return s;
}

/** Exit codes: 0 done (no blocked/error), 1 some video ended blocked/error or the batch stopped, 2 nothing ran. */
export async function runTranscripts(deps: RunTranscriptsDeps, args: string[]): Promise<number> {
  if (args.length > 1 || (args.length === 1 && !VIDEO_ID.test(args[0]))) {
    deps.err("usage: transcripts [<video-id>]");
    return 2;
  }
  let db: Db;
  try {
    db = deps.openDatabase(join(deps.root, "data", "ai-digest.db"));
  } catch (err) {
    deps.err(scrubUserinfo(err instanceof Error ? err.message : String(err)));
    return 2;
  }
  try {
    const store = createTranscriptStore(db);
    if (deps.proxy.warning) deps.err(deps.proxy.warning);
    const attempt = async (video: WaitingVideo) => {
      const result = await runChain(video, deps);
      store.recordAttempt(video.id, result, deps.now().toISOString());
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

    const waiting = store.waitingVideos(deps.now());
    deps.out(`transcripts: ${waiting.length} videos waiting proxy=${deps.proxy.state}`);
    if (waiting.length === 0) {
      deps.out("No videos waiting for a transcript");
      return 0;
    }
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<TranscriptStatus, number>;
    let bad = false;
    let streak = 0;
    let degraded = 0; // ok rows the primary mechanism reached only through the watch page
    for (const [i, video] of waiting.entries()) {
      if (i > 0) await deps.sleep(PAUSE_MS);
      let status: TranscriptStatus;
      try {
        const row = await attempt(video);
        deps.out(line(video.id, row));
        status = row.status;
        if (row.status === "ok" && row.detail?.startsWith("innertube ")) degraded += 1;
      } catch (e) {
        // One bad video never ends the batch: report it and go on.
        deps.out(`video=${video.id} status=error detail="${sanitizeDetail(describeError(e))}"`);
        status = "error";
      }
      counts[status] += 1;
      if (failing(status)) bad = true;
      streak = status === "blocked" ? streak + 1 : 0;
      if (streak >= BLOCKED_STREAK_LIMIT) {
        deps.out(`stopped: ${BLOCKED_STREAK_LIMIT} videos blocked in a row`);
        bad = true;
        break;
      }
    }
    deps.out(`transcripts: ${STATUSES.map((s) => `${s}=${counts[s]}`).join(" ")} degraded=${degraded}`);
    return bad ? 1 : 0;
  } finally {
    db.close();
  }
}
