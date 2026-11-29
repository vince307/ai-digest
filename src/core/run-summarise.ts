import { join } from "node:path";
import { describeDbError } from "./portal/log";
import { ATTEMPT_LIMIT, STUCK_AFTER_MS } from "./db/attempts";
import { POST_BATCH_CAP, postsDeferred as deferredPosts } from "./summarise/batch";
import { createPendingFailures } from "./pending-failures";
import { createSummaryStore } from "./db/summaries";
import { openDatabase, type Db } from "./db/open";
import { engineDbPath } from "./paths";
import { describeError } from "./fatal";
import { POST_ID, sanitizeDetail, VIDEO_ID } from "./transcripts/types";
import { createAgentSummariser, type Summariser } from "./summarise/agent";
import { buildPostMessage, buildUserMessage, channelLabels, labelFor } from "./summarise/input";
import { query } from "@anthropic-ai/claude-agent-sdk";
import { effectiveSummariseConfig, type SettingsStore } from "./settings/effective";
import { recordPlanReadings } from "./db/plan";
import { recordCall, type CallRow } from "./db/usage";
import type { PlanRecorder } from "./usage/plan";
import { poolTokens, type UsageRecorder } from "./usage/extract";

export interface RunSummariseDeps {
  root: string;
  env: NodeJS.ProcessEnv;
  openDatabase: (path: string) => Db;
  now: () => Date;
  prompt: { text: string; sha256: string };
  channels: () => Map<string, string>;
  summarise: Summariser;
  postPrompt: { text: string; sha256: string };
  summarisePost: Summariser;
  /** Writes one call row; tests inject a faulty one. Defaults to the `usage.db` store under `root`. */
  recordUsage?: (row: CallRow, now: Date) => void;
  /** Stores plan-window readings (default `recordPlanReadings`); returns the rows written. A throw prints `plan=record_failed`. */
  recordPlan?: typeof recordPlanReadings;
  /** Where the prompts and the model came from (the `summarise:` header words). */
  settings: { model: string; promptSource: "data" | "image"; postPromptSource: "data" | "image"; store: SettingsStore; fault?: unknown; retries?: number };
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunSummariseDeps(root: string): RunSummariseDeps {
  // One snapshot per process; a fresh env so the store resolves under this root, whatever the process environment says.
  const effective = effectiveSummariseConfig({ AI_DIGEST_ROOT: root });
  const { prompt, postPrompt, model } = effective;
  return {
    root,
    env: process.env,
    openDatabase,
    now: () => new Date(),
    prompt,
    channels: () => channelLabels(join(root, "data", "channels.json")),
    summarise: createAgentSummariser({ query, prompt, model }),
    postPrompt,
    summarisePost: createAgentSummariser({ query, prompt: postPrompt, model }),
    settings: { model, promptSource: prompt.source, postPromptSource: postPrompt.source, store: effective.store, retries: effective.retries, ...(effective.fault === undefined ? {} : { fault: effective.fault }) },
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

/** ` | Name CODE` of the store's own fault, only for a `too_new|unreadable` store; never a message or path. */
function settingsFaultTail(s: { store: SettingsStore; fault?: unknown }): string {
  if ((s.store !== "too_new" && s.store !== "unreadable") || s.fault === undefined) return "";
  const tail = describeDbError(s.fault);
  return tail ? ` | ${tail}` : "";
}

const FAILURE_STREAK_LIMIT = 3;
const RECENT_WINDOW_MS = 168 * 3600 * 1000;
const kindOf = (id: string): "video" | "post" => (POST_ID.test(id) ? "post" : "video");
const USAGE = "usage: summarise [--force] [<video-id>|<post-id>]";

/** Environment failures are held (rule R, `pending-failures.ts`) except for an item (video or post) waiting `STUCK_AFTER_MS` (since its transcript or text), counted at once (` counted=age`).
 * Exit codes: 0 all ok, 1 an item failed or the batch stopped, 2 nothing ran (usage, API key, ineligible id, database, auth). */
export async function runSummarise(deps: RunSummariseDeps, args: string[]): Promise<number> {
  // Checked first and without echoing the value: an API key would silently bill the API instead of the subscription.
  if (deps.env.ANTHROPIC_API_KEY !== undefined) {
    deps.err("ANTHROPIC_API_KEY is set in the environment: unset it (the digest runs on the subscription token)");
    return 2;
  }
  const force = args.includes("--force");
  const ids = args.filter((a) => a !== "--force");
  if (ids.length > 1 || args.length - ids.length > 1 || (ids.length === 1 && !VIDEO_ID.test(ids[0]) && !POST_ID.test(ids[0])) || (force && ids.length === 0)) {
    deps.err(USAGE);
    return 2;
  }
  let db: Db;
  try {
    db = deps.openDatabase(engineDbPath(deps.root));
  } catch (err) {
    deps.err(describeError(err));
    return 2;
  }
  try {
    const store = createSummaryStore(db);
    const channels = deps.channels();
    const prompt8 = (id: string) => (kindOf(id) === "post" ? deps.postPrompt : deps.prompt).sha256.slice(0, 8);

    // Summarises one video or post. It writes nothing: a success hands back `commit` (the caller prints the outcome
    // first, then saves), a failure is held or counted by the caller (item and environment failures are held, rule R,
    // `pending-failures.ts`; an auth/limit failure is never recorded).
    // Usage of every attempt: the totals cover measured attempts (failures included); a write fault only sets the flag.
    const record = deps.recordUsage ?? ((row: CallRow, now: Date) => recordCall({ AI_DIGEST_ROOT: deps.root }, row, now));
    let usageFailed = false;
    let usageTokens = 0;
    let usageCost = 0;
    let usageMeasured = false;
    const recorderFor = (bind: { source: "summarise" | "summarise_post"; itemId: string; promptSha256: string }): UsageRecorder => (u) => {
      if (u.measured !== "none") {
        usageMeasured = true;
        usageTokens += poolTokens(u);
        usageCost += u.costUsd ?? 0;
      }
      try {
        record({ ...u, ...bind, model: u.model ?? deps.settings.model }, deps.now());
      } catch {
        usageFailed = true;
      }
    };
    // Plan-window readings: rows written, or a failed write (never an outcome).
    const recordPlan = deps.recordPlan ?? recordPlanReadings;
    let planRows = 0;
    let planFailed = false;
    let planEvents = 0;
    let planUnparsed = 0;
    const planFor = (source: "summarise" | "summarise_post"): PlanRecorder => (readings, note) => {
      planEvents += 1;
      planUnparsed += note?.unparsed ?? 0;
      if (readings.length === 0) return;
      try {
        planRows += recordPlan({ AI_DIGEST_ROOT: deps.root }, readings, source, deps.now());
      } catch {
        planFailed = true;
      }
    };
    const usageWords = () =>
      ` tokens=${usageMeasured ? usageTokens : "-"} cost_usd=${usageMeasured ? usageCost.toFixed(4) : "-"} usage=${usageFailed ? "record_failed" : "ok"} plan=${planFailed ? "record_failed" : planRows} plan_events=${planEvents} plan_unparsed=${planUnparsed}`;
    const isItemFailure = (o: { auth: boolean; limit: boolean; environment: boolean }) => !o.auth && !o.limit && !o.environment;
    const klass = (o: { auth: boolean; limit: boolean; environment: boolean }) =>
      o.auth || o.limit ? "" : o.environment ? " class=environment" : " class=item";
    const summariseOne = async (id: string) => {
      const found = store.findInput(id);
      if ("reason" in found) return found;
      const isPost = found.kind === "post";
      const { message, inputChars, trimmed } = isPost
        ? buildPostMessage({ ...found.input, complete: found.input.complete === true })
        : buildUserMessage({ ...found.input, channel: labelFor(channels, found.input.sourceId) });
      const onUsage = recorderFor({ source: isPost ? "summarise_post" : "summarise", itemId: id, promptSha256: (isPost ? deps.postPrompt : deps.prompt).sha256 });
      const outcome = await (isPost ? deps.summarisePost : deps.summarise)(message, { onUsage, onPlan: planFor(isPost ? "summarise_post" : "summarise") });
      if (!outcome.ok) return { outcome };
      const previous = store.get(id);
      const commit = () =>
        store.save({
          itemId: id,
          summary: outcome.summary,
          model: outcome.model,
          promptSha256: (isPost ? deps.postPrompt : deps.prompt).sha256,
          inputChars,
          trimmed,
          usage: outcome.usage,
          costUsd: outcome.costUsd,
          createdAt: deps.now().toISOString(),
        });
      const line =
        `${kindOf(id)}=${id} verdict=${outcome.summary.verdict} model=${outcome.model} prompt=${prompt8(id)} chars=${inputChars} ` +
        `trimmed=${trimmed ? 1 : 0} cost_usd=${outcome.costUsd ?? "-"}`;
      return { outcome, line, previous, commit };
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
          r.reason === "no_ok_transcript" ? (kindOf(id) === "post" ? "no stored text" : `no usable transcript (status ${r.transcriptStatus})`) : r.reason === "unknown" ? "unknown id" : `not an accepted ${kindOf(id)}`;
        deps.err(`${id}: ${why}`);
        return 2;
      }
      if (!r.outcome.ok) {
        deps.err(`${kindOf(id)}=${id} failed attempts=${r.outcome.attempts}${klass(r.outcome)} reason="${r.outcome.reason}"`);
        // No batch and no streak: an item failure is counted at once, an environment/auth/limit one never.
        const attempts = isItemFailure(r.outcome) ? store.recordFailure(id, r.outcome.reason, deps.now().toISOString()) : 0;
        if (attempts >= ATTEMPT_LIMIT) deps.err(`${kindOf(id)}=${id} exhausted failures=${attempts}`);
        return r.outcome.auth ? 2 : 1;
      }
      deps.err(r.line!);
      try {
        r.commit!();
      } catch (err) {
        // A paid success whose save threw: visible as such, never a counted attempt (as in the batch).
        deps.err(`${kindOf(id)}=${id} failed class=environment record=failed | ${sanitizeDetail(describeError(err))}`);
        return 1;
      }
      if (r.previous) deps.err(`${kindOf(id)}=${id} verdict ${r.previous.summary.verdict} → ${r.outcome.summary.verdict} prompt=${prompt8(id)}`);
      deps.out(JSON.stringify(r.outcome.summary, null, 2));
      return 0;
    }

    const batchStart = deps.now();
    const waitingVideos = store.waitingForSummary();
    const waitingPosts = store.waitingPosts();
    // Videos first, then at most POST_BATCH_CAP posts; the rest of the posts wait for the next run.
    const waiting = [...waitingVideos, ...waitingPosts.slice(0, POST_BATCH_CAP)];
    const postsDeferred = deferredPosts(waitingPosts.length);
    deps.out(
      `summarise: ${waitingVideos.length} videos waiting no_transcript=${store.countNoTranscript()} exhausted=${store.countExhausted()} ` +
        `posts_waiting=${waitingPosts.length} posts_exhausted=${store.countPostsExhausted()} ` +
        `model=${deps.settings.model} prompt=${deps.settings.promptSource}/${deps.prompt.sha256.slice(0, 8)} ` +
        `post_prompt=${deps.settings.postPromptSource}/${deps.postPrompt.sha256.slice(0, 8)}${(deps.settings.retries ?? 0) > 0 ? ` settings_retry=${deps.settings.retries}` : ""} settings=${deps.settings.store}${settingsFaultTail(deps.settings)}`,
    );
    let ok = 0;
    let failed = 0;
    let exhausted = 0;
    let uncounted = 0; // environment failures stored without spending an attempt
    let streak = 0;
    let stopped = false;
    let hadPass = false;
    const pending = createPendingFailures<{ id: string; reason: string }>();
    const pendingItems = createPendingFailures<{ id: string; reason: string }>();
    const verdicts = { video: { watch: 0, skim: 0, skip: 0 }, post: { watch: 0, skim: 0, skip: 0 } };
    // The stored video verdicts of the last week, read once when the line is printed (tonight's saves included).
    const recentWords = () => {
      try {
        const r = store.recentVideoVerdicts(new Date(deps.now().getTime() - RECENT_WINDOW_MS).toISOString());
        return ` recent_watch=${r.watch} recent_skim=${r.skim} recent_skip=${r.skip}`;
      } catch {
        return " recent_watch=- recent_skim=- recent_skip=-";
      }
    };
    const summaryLine = () => {
      const v = verdicts.video;
      const p = verdicts.post;
      return (
        `summarise: ok=${ok} failed=${failed} exhausted=${exhausted} uncounted=${uncounted} posts_deferred=${postsDeferred}` +
        ` watch=${v.watch} skim=${v.skim} skip=${v.skip} post_watch=${p.watch} post_skim=${p.skim} post_skip=${p.skip}${recentWords()}${usageWords()}`
      );
    };
    if (waiting.length === 0) {
      deps.out("No videos waiting for a summary");
      deps.out(summaryLine());
      return 0;
    }
    // Counts held environment failures: they are recorded now that the batch showed the environment works.
    const settle = (entries: { id: string; reason: string }[]) => {
      for (const e of entries) {
        try {
          const attempts = store.recordFailure(e.id, e.reason, deps.now().toISOString());
          deps.out(`${kindOf(e.id)}=${e.id} counted failures=${attempts}`);
          if (attempts >= ATTEMPT_LIMIT) {
            deps.out(`${kindOf(e.id)}=${e.id} exhausted failures=${attempts}`);
            exhausted += 1;
          }
        } catch (err) {
          deps.out(`${kindOf(e.id)}=${e.id} count=failed | ${sanitizeDetail(describeError(err))}`);
        }
      }
    };
    const notTried = () => waiting.length - ok - failed;
    // One item's database error (the save, a failure write) ends that item, never the batch.
    const databaseFailure = (id: string, err: unknown): boolean => {
      const cause = sanitizeDetail(describeError(err));
      deps.out(`${kindOf(id)}=${id} failed class=environment record=failed | ${cause}`);
      failed += 1;
      streak += 1;
      if (streak >= FAILURE_STREAK_LIMIT) {
        deps.out(`stopped: ${FAILURE_STREAK_LIMIT} summaries failed in a row not_tried=${notTried()}`);
        stopped = true;
        uncounted += pending.drop() + pendingItems.drop();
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
        deps.out(`${kindOf(video.id)}=${video.id} skipped reason=${r.reason}`);
        failed += 1;
        continue;
      }
      if (r.outcome.ok) {
        // The outcome line first, then the write: a save that throws is a visible, uncounted environment failure.
        deps.out(r.line!);
        try {
          r.commit!();
        } catch (err) {
          if (databaseFailure(video.id, err)) break;
          continue;
        }
        ok += 1;
        verdicts[kindOf(video.id)][r.outcome.summary.verdict] += 1;
        streak = 0;
        hadPass = true;
        settle([...pending.pass(), ...pendingItems.pass()]);
        continue;
      }
      // An item or environment failure of an item waiting >= STUCK_AFTER_MS is counted at once, not held.
      const holdable = r.outcome.environment || isItemFailure(r.outcome);
      const aged = holdable && batchStart.getTime() - Date.parse(video.waitingSince) >= STUCK_AFTER_MS;
      deps.out(
        `${kindOf(video.id)}=${video.id} failed attempts=${r.outcome.attempts}${klass(r.outcome)}${aged ? " counted=age" : ""} reason="${r.outcome.reason}"`,
      );
      let attempts = 0;
      if (aged) {
        try {
          attempts = store.recordFailure(video.id, r.outcome.reason, deps.now().toISOString());
        } catch (err) {
          deps.out(`${kindOf(video.id)}=${video.id} count=failed | ${sanitizeDetail(describeError(err))}`);
        }
      }
      if (!aged && r.outcome.environment) pending.add({ id: video.id, reason: r.outcome.reason });
      if (!aged && isItemFailure(r.outcome)) pendingItems.add({ id: video.id, reason: r.outcome.reason });
      failed += 1;
      streak += 1;
      if (attempts >= ATTEMPT_LIMIT) {
        deps.out(`${kindOf(video.id)}=${video.id} exhausted failures=${attempts}`);
        exhausted += 1;
      }
      if (r.outcome.auth) {
        deps.out(`stopped: authentication failure${r.outcome.error ? ` error=${r.outcome.error}` : ""} not_tried=${notTried()}`);
        uncounted += pending.drop() + pendingItems.drop();
        deps.out(summaryLine());
        return ok === 0 ? 2 : 1;
      }
      if (r.outcome.limit) {
        deps.out(`stopped: usage or rate limit (${r.outcome.reason}) not_tried=${notTried()}`);
        uncounted += pending.drop() + pendingItems.drop();
        deps.out(summaryLine());
        return 1;
      }
      if (streak >= FAILURE_STREAK_LIMIT) {
        deps.out(`stopped: ${FAILURE_STREAK_LIMIT} summaries failed in a row not_tried=${notTried()}`);
        stopped = true;
        uncounted += pending.drop() + pendingItems.drop();
        break;
      }
    }
    // Environment failures need a pass (rule R); an item failure is the item's own and is counted at a natural end.
    const ended = pending.end(hadPass);
    const endedItems = pendingItems.end(true);
    settle([...ended.toCount, ...endedItems.toCount]);
    uncounted += ended.dropped + endedItems.dropped;
    deps.out(summaryLine());
    return failed > 0 || stopped ? 1 : 0;
  } finally {
    db.close();
  }
}
