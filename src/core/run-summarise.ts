import { join } from "node:path";
import { ATTEMPT_LIMIT, STUCK_AFTER_MS } from "./db/attempts";
import { createPendingFailures } from "./pending-failures";
import { createSummaryStore } from "./db/summaries";
import { openDatabase, type Db } from "./db/open";
import { describeError } from "./fatal";
import { sanitizeDetail, VIDEO_ID } from "./transcripts/types";
import { createAgentSummariser, type Summariser } from "./summarise/agent";
import { buildUserMessage, channelLabels, labelFor, loadPrompt, PROMPT_PATH } from "./summarise/input";
import { query } from "@anthropic-ai/claude-agent-sdk";

export interface RunSummariseDeps {
  root: string;
  env: NodeJS.ProcessEnv;
  openDatabase: (path: string) => Db;
  now: () => Date;
  prompt: { text: string; sha256: string };
  channels: () => Map<string, string>;
  summarise: Summariser;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunSummariseDeps(root: string): RunSummariseDeps {
  const prompt = loadPrompt(PROMPT_PATH);
  return {
    root,
    env: process.env,
    openDatabase,
    now: () => new Date(),
    prompt,
    channels: () => channelLabels(join(root, "data", "channels.json")),
    summarise: createAgentSummariser({ query, prompt }),
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const FAILURE_STREAK_LIMIT = 3;
const USAGE = "usage: summarise [--force] [<video-id>]";

/** Environment failures are held (rule R, `pending-failures.ts`) except for a video waiting `STUCK_AFTER_MS` (since its transcript), counted at once (` counted=age`).
 * Exit codes: 0 all ok, 1 an item failed or the batch stopped, 2 nothing ran (usage, API key, ineligible id, database, auth). */
export async function runSummarise(deps: RunSummariseDeps, args: string[]): Promise<number> {
  // Checked first and without echoing the value: an API key would silently bill the API instead of the subscription.
  if (deps.env.ANTHROPIC_API_KEY !== undefined) {
    deps.err("ANTHROPIC_API_KEY is set in the environment: unset it (the digest runs on the subscription token)");
    return 2;
  }
  const force = args.includes("--force");
  const ids = args.filter((a) => a !== "--force");
  if (ids.length > 1 || args.length - ids.length > 1 || (ids.length === 1 && !VIDEO_ID.test(ids[0])) || (force && ids.length === 0)) {
    deps.err(USAGE);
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
    const store = createSummaryStore(db);
    const channels = deps.channels();
    const prompt8 = deps.prompt.sha256.slice(0, 8);

    // Summarises one video and saves the row on success. Only an item failure is recorded here; an environment
    // failure is held by the batch (rule R, `pending-failures.ts`) and an auth/limit failure is never recorded.
    const klass = (o: { auth: boolean; limit: boolean; environment: boolean }) =>
      o.auth || o.limit ? "" : o.environment ? " class=environment" : " class=item";
    const summariseOne = async (id: string) => {
      const found = store.findInput(id);
      if ("reason" in found) return found;
      const { message, inputChars, trimmed } = buildUserMessage({ ...found.input, channel: labelFor(channels, found.input.sourceId) });
      const outcome = await deps.summarise(message);
      if (!outcome.ok) {
        // Usage/rate limits and authentication are account-wide, environment failures are not the video's: not counted here.
        const attempts = outcome.auth || outcome.limit || outcome.environment ? 0 : store.recordFailure(id, outcome.reason, deps.now().toISOString());
        return { outcome, attempts };
      }
      const previous = store.get(id);
      store.save({
        itemId: id,
        summary: outcome.summary,
        model: outcome.model,
        promptSha256: deps.prompt.sha256,
        inputChars,
        trimmed,
        usage: outcome.usage,
        costUsd: outcome.costUsd,
        createdAt: deps.now().toISOString(),
      });
      const line =
        `video=${id} verdict=${outcome.summary.verdict} model=${outcome.model} prompt=${prompt8} chars=${inputChars} ` +
        `trimmed=${trimmed ? 1 : 0} cost_usd=${outcome.costUsd ?? "-"}`;
      return { outcome, line, previous, attempts: 0 };
    };

    if (ids.length === 1) {
      const id = ids[0];
      const existing = store.get(id);
      if (existing && !force) {
        deps.out(JSON.stringify(existing.summary, null, 2));
        return 0;
      }
      const r = await summariseOne(id);
      if ("reason" in r) {
        const why =
          r.reason === "no_ok_transcript" ? `no usable transcript (status ${r.transcriptStatus})` : r.reason === "unknown" ? "unknown id" : "not an accepted video";
        deps.err(`${id}: ${why}`);
        return 2;
      }
      if (!r.outcome.ok) {
        deps.err(`video=${id} failed attempts=${r.outcome.attempts}${klass(r.outcome)} reason="${r.outcome.reason}"`);
        if (r.attempts >= ATTEMPT_LIMIT) deps.err(`video=${id} exhausted failures=${r.attempts}`);
        return r.outcome.auth ? 2 : 1;
      }
      deps.err(r.line!);
      if (r.previous) deps.err(`video=${id} verdict ${r.previous.summary.verdict} → ${r.outcome.summary.verdict} prompt=${prompt8}`);
      deps.out(JSON.stringify(r.outcome.summary, null, 2));
      return 0;
    }

    const batchStart = deps.now();
    const waiting = store.waitingForSummary();
    deps.out(`summarise: ${waiting.length} videos waiting no_transcript=${store.countNoTranscript()} exhausted=${store.countExhausted()}`);
    if (waiting.length === 0) {
      deps.out("No videos waiting for a summary");
      return 0;
    }
    let ok = 0;
    let failed = 0;
    let exhausted = 0;
    let uncounted = 0; // environment failures stored without spending an attempt
    let streak = 0;
    let stopped = false;
    let hadPass = false;
    const pending = createPendingFailures<{ id: string; reason: string }>();
    const summaryLine = () => `summarise: ok=${ok} failed=${failed} exhausted=${exhausted} uncounted=${uncounted}`;
    // Counts held environment failures: they are recorded now that the batch showed the environment works.
    const settle = (entries: { id: string; reason: string }[]) => {
      for (const e of entries) {
        try {
          const attempts = store.recordFailure(e.id, e.reason, deps.now().toISOString());
          deps.out(`video=${e.id} counted failures=${attempts}`);
          if (attempts >= ATTEMPT_LIMIT) {
            deps.out(`video=${e.id} exhausted failures=${attempts}`);
            exhausted += 1;
          }
        } catch (err) {
          deps.out(`video=${e.id} count=failed | ${sanitizeDetail(describeError(err))}`);
        }
      }
    };
    const notTried = () => waiting.length - ok - failed;
    // One video's database error (the save, a failure write) ends that video, never the batch.
    const databaseFailure = (id: string, err: unknown): boolean => {
      const cause = sanitizeDetail(describeError(err));
      deps.out(`video=${id} failed class=environment record=failed | ${cause}`);
      pending.add({ id, reason: `database write failed: ${cause}` });
      failed += 1;
      streak += 1;
      if (streak >= FAILURE_STREAK_LIMIT) {
        deps.out(`stopped: ${FAILURE_STREAK_LIMIT} summaries failed in a row not_tried=${notTried()}`);
        stopped = true;
        uncounted += pending.drop();
        return true;
      }
      return false;
    };
    for (const video of waiting) {
      let r: Awaited<ReturnType<typeof summariseOne>>;
      try {
        r = await summariseOne(video.id);
      } catch (err) {
        if (databaseFailure(video.id, err)) break;
        continue;
      }
      if ("reason" in r) {
        deps.out(`video=${video.id} skipped reason=${r.reason}`);
        failed += 1;
        continue;
      }
      if (r.outcome.ok) {
        deps.out(r.line!);
        ok += 1;
        streak = 0;
        hadPass = true;
        settle(pending.pass());
        continue;
      }
      // An environment failure of a video waiting >= STUCK_AFTER_MS is counted at once, not held by rule R.
      const aged = r.outcome.environment && batchStart.getTime() - Date.parse(video.waitingSince) >= STUCK_AFTER_MS;
      deps.out(
        `video=${video.id} failed attempts=${r.outcome.attempts}${klass(r.outcome)}${aged ? " counted=age" : ""} reason="${r.outcome.reason}"`,
      );
      let attempts = r.attempts;
      if (aged) {
        try {
          attempts = store.recordFailure(video.id, r.outcome.reason, deps.now().toISOString());
        } catch (err) {
          deps.out(`video=${video.id} count=failed | ${sanitizeDetail(describeError(err))}`);
        }
      }
      if (r.outcome.environment && !aged) pending.add({ id: video.id, reason: r.outcome.reason });
      failed += 1;
      streak += 1;
      if (attempts >= ATTEMPT_LIMIT) {
        deps.out(`video=${video.id} exhausted failures=${attempts}`);
        exhausted += 1;
      }
      if (r.outcome.auth) {
        deps.out(`stopped: authentication failure not_tried=${notTried()}`);
        uncounted += pending.drop();
        deps.out(summaryLine());
        return ok === 0 ? 2 : 1;
      }
      if (r.outcome.limit) {
        deps.out(`stopped: usage or rate limit (${r.outcome.reason}) not_tried=${notTried()}`);
        uncounted += pending.drop();
        deps.out(summaryLine());
        return 1;
      }
      if (streak >= FAILURE_STREAK_LIMIT) {
        deps.out(`stopped: ${FAILURE_STREAK_LIMIT} summaries failed in a row not_tried=${notTried()}`);
        stopped = true;
        uncounted += pending.drop();
        break;
      }
    }
    const ended = pending.end(hadPass);
    settle(ended.toCount);
    uncounted += ended.dropped;
    deps.out(summaryLine());
    return failed > 0 || stopped ? 1 : 0;
  } finally {
    db.close();
  }
}
