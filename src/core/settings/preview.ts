import { join } from "node:path";
import { setPause, TURN_MAX_MS } from "../db/chat";
import { engineMigrationsDir } from "../db/open";
import { readOnlyHandle, withReadPass } from "../db/read-only";
import { beginPreview, finishPreview, settleStalePreviews, type PreviewStatus } from "../db/settings";
import { createSummaryStore } from "../db/summaries";
import { engineDbPath } from "../paths";
import { portalLog, type LogDeps } from "../portal/log";
import { engineRoot } from "../status/engine-root";
import { childEnv, limitWords } from "../chat/agent";
import { activeTurn, beginTurn, clearTurn, endTurn as end, stopTurn, type Active } from "../chat/active-turn";
import { DEADLINE_GRACE_MS, withDeadline } from "../chat/deadline";
import { faultWord, resolveClaudeExecutable, runActiveMarker, runAvailability, type Refusal } from "../chat/guards";
import { chatQueryFor, type QuerySourceDeps } from "../chat/query-source";
import { buildPostMessage, buildUserMessage, channelLabels, labelFor } from "../summarise/input";
import { summarySchema, type Summary } from "../summarise/schema";
import { createHash } from "node:crypto";
import { isPromptKind, isSummaryModel, type PromptKind } from "./models";
import { MAX_PROMPT_CHARS } from "./operations";
import { createPreviewAgent, type PreviewAgent } from "./preview-agent";
import type { recordCall } from "../db/usage";
import type { recordPlanReadings } from "../db/plan";
import { bindPlan, bindUsage, tokensWord } from "../usage/record";

type Env = Record<string, string | undefined>;

const POLL_MS = 15_000;
const FALLBACK_PAUSE_MS = 5 * 3600_000;

export interface PreviewRequest {
  kind: PromptKind;
  itemId: string;
  text: string;
  model: string;
}
export type PreviewEvent =
  | { type: "meta"; previewId: number; turnId: string }
  | { type: "done"; summary: Summary; model: string; stored: Summary | null }
  | { type: "stopped"; reason: string }
  | { type: "paused"; reason: string; until?: Date }
  | { type: "error"; reason: string };
export type PreviewRefusal = Refusal | "unavailable" | "invalid" | "no_text";
export type PreviewResult =
  | { state: "busy" }
  | { state: "refused"; refusal: PreviewRefusal; until?: Date }
  | { state: "finished"; status: Exclude<PreviewStatus, "interrupted">; reason: string | null; previewId: number };

/** What the preview reads about an item: the model message, the kind of the item and its current summary. */
export type PreviewInput =
  | { state: "ok"; kind: "video" | "post"; message: string; stored: Summary | null }
  | { state: "none" }
  | { state: "unavailable" };

export interface PreviewDeps {
  now?: () => Date;
  /** Tests inject the adapter; production builds it from `chatQueryFor`. */
  agent?: PreviewAgent;
  readInput?: (env: Env, itemId: string) => PreviewInput;
  claudeExecutable?: string | null;
  resolveExecutable?: () => string | null;
  signal?: AbortSignal;
  pollMs?: number;
  queryDeps?: QuerySourceDeps;
  log?: LogDeps;
  availability?: typeof runAvailability;
  /** Tests inject the usage writer; production uses `recordCall`. */
  recordUsage?: typeof recordCall;
  recordPlan?: typeof recordPlanReadings;
}

export { activeTurn, stopTurn };

/** The item's model message and current summary from the engine database, read-only; never writes. */
export function readPreviewInput(env: Env, itemId: string): PreviewInput {
  const root = engineRoot(env);
  if (root === null) return { state: "unavailable" };
  const handle = readOnlyHandle(engineDbPath(root), engineMigrationsDir, { env });
  if (!handle.ok) return { state: "unavailable" };
  const pass = withReadPass(
    handle,
    (db): PreviewInput => {
      const store = createSummaryStore(db);
      const found = store.findInput(itemId);
      if (!("input" in found)) return { state: "none" };
      let stored: Summary | null = null;
      try {
        const parsed = summarySchema.safeParse(store.get(itemId)?.summary);
        stored = parsed.success ? parsed.data : null;
      } catch {
        stored = null; // a stored row that is not JSON is simply no comparison
      }
      const built =
        found.kind === "post"
          ? buildPostMessage({ ...found.input, complete: found.input.complete === true })
          : buildUserMessage({ ...found.input, channel: labelFor(channelLabels(join(root, "data", "channels.json")), found.input.sourceId) });
      return { state: "ok", kind: found.kind, message: built.message, stored };
    },
    { log: undefined },
  );
  return pass.ok ? pass.value : { state: "unavailable" };
}

/** Bad request words of the candidate, before anything runs; null when the request is well-formed. */
function invalid(req: PreviewRequest): boolean {
  return (
    !isPromptKind(req.kind) ||
    typeof req.itemId !== "string" ||
    typeof req.text !== "string" ||
    req.text.trim() === "" ||
    req.text.length > MAX_PROMPT_CHARS ||
    req.text.includes("\0") ||
    typeof req.model !== "string" ||
    !isSummaryModel(req.model)
  );
}

/**
 * One preview = one model call with the candidate prompt and model on a chosen item, behind the chat guards and the
 * shared daily budget. The sibling of `runShareGeneration`: same slot, guards and limit pause. The only write is the
 * `previews` row (and the chat pause on a rejected limit); a summary is never saved.
 */
export async function runSettingsPreview(env: Env, req: PreviewRequest, emit: (e: PreviewEvent) => void, deps: PreviewDeps = {}): Promise<PreviewResult> {
  if (invalid(req)) {
    logPreview("refused", "reason=bad_request", deps);
    emit({ type: "error", reason: "invalid" });
    return { state: "refused", refusal: "invalid" };
  }
  const turn = beginTurn();
  if (!turn) {
    logPreview("busy", "reason=busy", deps);
    return { state: "busy" };
  }
  try {
    const words: { extra: string; cause: string; tokens?: number | null } = { extra: "", cause: "none" };
    const result = await execute(
      turn,
      env,
      req,
      (e) => {
        try {
          emit(e);
        } catch {
          // the client is gone; the preview still ends and is stored
        }
      },
      deps,
      words,
    );
    if (result.state === "finished") logPreview(result.status, `reason=${result.reason ?? "none"}${words.extra} cause=${words.cause}${tokensWord(words.tokens ?? null)}`, deps);
    else if (result.state === "refused") logPreview("refused", `reason=${result.refusal}`, deps);
    return result;
  } finally {
    clearTurn();
  }
}

/** One `portal: settings_preview=<status> reason=<fixed word>` line: never a prompt, an item id or an error message. */
function logPreview(outcome: string, detail: string, deps: PreviewDeps): void {
  portalLog(`settings_preview=${outcome}`, { detail, dedup: false }, deps.log);
}

function refuse(emit: (e: PreviewEvent) => void, refusal: PreviewRefusal, until?: Date): PreviewResult {
  if (refusal === "run_active" || refusal === "window" || refusal === "paused" || refusal === "budget" || refusal === "pool_day" || refusal === "pool_thread") {
    emit({ type: "paused", reason: refusal, ...(until ? { until } : {}) });
  } else {
    emit({ type: "error", reason: refusal });
  }
  return { state: "refused", refusal, ...(until ? { until } : {}) };
}

/** The fixed log word of an end we decided by our own abort. */
const END_CAUSE: Readonly<Record<string, string>> = { error: "timeout", run_active: "run_active", disconnected: "disconnected", stopped: "stopped" };

async function execute(turn: Active, env: Env, req: PreviewRequest, emit: (e: PreviewEvent) => void, deps: PreviewDeps, words: { extra: string; cause: string; tokens?: number | null }): Promise<PreviewResult> {
  const clock = deps.now ?? (() => new Date());
  const startedAt = clock();
  // Existence-gated like every settler: it creates no file. A store that cannot be opened is a refusal.
  try {
    settleStalePreviews(env, startedAt);
  } catch (e) {
    portalLog("settings_db=error", { error: e }, deps.log);
    return refuse(emit, "unavailable");
  }

  const input = (deps.readInput ?? readPreviewInput)(env, req.itemId);
  if (input.state === "unavailable") return refuse(emit, "unavailable");
  if (input.state === "none") return refuse(emit, "no_text");
  if (input.kind !== (req.kind === "summarise" ? "video" : "post")) return refuse(emit, "invalid");

  const source = deps.agent ? null : chatQueryFor(env, deps.queryDeps);
  const fake = source?.mode === "fake";
  const claudeExecutable = deps.claudeExecutable !== undefined ? deps.claudeExecutable : fake ? null : (deps.resolveExecutable ?? resolveClaudeExecutable)();
  let avail;
  try {
    avail = (deps.availability ?? runAvailability)(env, startedAt, { claudeExecutable, fake, log: deps.log });
  } catch (e) {
    portalLog(faultWord(e, "settings_db=error"), { error: e }, deps.log);
    return refuse(emit, "unavailable");
  }
  if (avail.state !== "ok") return refuse(emit, avail.state, avail.until);

  const agent = deps.agent ?? (source ? createPreviewAgent({ query: source.query, claudeExecutable: claudeExecutable ?? null, env: childEnv(env) }) : null);
  if (!agent) return refuse(emit, "disabled");

  // The first write to settings.db: every refusal above wrote nothing.
  let previewId: number;
  try {
    previewId = beginPreview(env, { kind: req.kind, model: req.model, promptSha256: createHash("sha256").update(Buffer.from(req.text, "utf8")).digest("hex") }, clock());
  } catch (e) {
    portalLog("settings_db=error", { error: e }, deps.log);
    return refuse(emit, "unavailable");
  }
  emit({ type: "meta", previewId, turnId: turn.id });

  const onSignal = () => end(turn, "interrupted", "disconnected");
  if (deps.signal?.aborted) onSignal();
  else deps.signal?.addEventListener("abort", onSignal, { once: true });
  const maxTimer = setTimeout(() => end(turn, "error", "error"), TURN_MAX_MS);
  const poll = setInterval(() => {
    if (runActiveMarker(env, clock(), deps.log)) end(turn, "paused", "run_active");
  }, deps.pollMs ?? POLL_MS);

  const usage = bindUsage(env, { source: "preview", model: req.model, itemId: req.itemId, previewId, turnId: turn.id }, { now: clock, log: deps.log, record: deps.recordUsage });
  const plan = bindPlan(env, "preview", { now: clock, log: deps.log, record: deps.recordPlan });
  let outcome;
  try {
    outcome = await withDeadline(agent({ systemPrompt: req.text, message: input.message, model: req.model, signal: turn.controller.signal, onUsage: usage.onUsage, onPlan: plan.onPlan }), TURN_MAX_MS + DEADLINE_GRACE_MS, () => {
      end(turn, "error", "error");
      return { kind: "error" as const, reason: "deadline", cause: "deadline" };
    });
  } catch {
    outcome = { kind: "error" as const, reason: "error", cause: "query_failed" };
  } finally {
    clearTimeout(maxTimer);
    clearInterval(poll);
    deps.signal?.removeEventListener("abort", onSignal);
  }

  words.tokens = usage.tokens();
  const finish = (status: Exclude<PreviewStatus, "interrupted">, reason: string): PreviewResult => {
    try {
      finishPreview(env, previewId, status, clock());
    } catch (e) {
      portalLog("settings_db=error", { error: e }, deps.log);
    }
    return { state: "finished", status, reason: status === "done" ? null : reason, previewId };
  };

  words.cause = outcome.kind === "complete" ? "none" : outcome.cause;
  if (turn.end && outcome.kind !== "complete") {
    const { reason } = turn.end;
    words.cause = outcome.cause === "deadline" ? "deadline" : (END_CAUSE[reason] ?? "none");
    if (reason === "run_active") {
      emit({ type: "paused", reason });
      return finish("paused", reason);
    }
    if (reason === "error") {
      emit({ type: "error", reason });
      return finish("failed", reason);
    }
    emit({ type: "stopped", reason });
    return finish("stopped", reason);
  }
  switch (outcome.kind) {
    case "complete": {
      words.extra = limitWords({ kind: "complete", ...(outcome.limitWarning ? { limitWarning: outcome.limitWarning } : {}) });
      const result = finish("done", "");
      emit({ type: "done", summary: outcome.summary, model: outcome.model, stored: input.stored });
      return result;
    }
    case "limit": {
      const until = outcome.resetsAt ?? new Date(clock().getTime() + FALLBACK_PAUSE_MS);
      words.extra = limitWords(outcome, until);
      try {
        setPause(env, until, "limit", clock());
      } catch (e) {
        portalLog("chat_db=error", { error: e }, deps.log);
      }
      const result = finish("paused", "limit");
      emit({ type: "paused", reason: "limit", until });
      return result;
    }
    case "auth": {
      const result = finish("failed", "auth");
      emit({ type: "error", reason: "auth" });
      return result;
    }
    case "stopped": {
      const result = finish("stopped", "stopped");
      emit({ type: "stopped", reason: "stopped" });
      return result;
    }
    default: {
      const result = finish("failed", "error");
      emit({ type: "error", reason: "error" });
      return result;
    }
  }
}
