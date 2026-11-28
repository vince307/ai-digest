import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  appendUserMessage,
  createThread,
  finishAssistantMessage,
  readThread,
  setPause,
  settleStale,
  startAssistantMessage,
  TURN_MAX_MS,
  updateAssistantContent,
  type ChatReason,
  type MessageStatus,
  type ThreadView,
} from "../db/chat";
import { portalLog, type LogDeps } from "../portal/log";
import { readItem, type ItemResult } from "../status/items";
import { CHAT_MODEL, thrownCause, childEnv, createChatAgent, limitWords, type ChatAgent, type ChatOutcome } from "./agent";
import { buildChatInput, ChatContextError, historyFromTurns, type HistoryMessage } from "./context";
import { activeTurn, beginTurn, clearTurn, endTurn as end, stopTurn, type Active } from "./active-turn";
import { DEADLINE_GRACE_MS, withDeadline } from "./deadline";
import { chatAvailability, faultWord, resolveClaudeExecutable, runActiveMarker, threadPoolRefusal, type Refusal } from "./guards";
import { chatQueryFor, type QuerySourceDeps } from "./query-source";
import type { recordCall } from "../db/usage";
import type { recordPlanReadings } from "../db/plan";
import { bindPlan, bindUsage, tokensWord } from "../usage/record";

type Env = Record<string, string | undefined>;

const PROMPT_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "prompts", "chat.md");
const TITLE_CHARS = 60;
const PERSIST_EVERY_MS = 1000;
const POLL_MS = 15_000;
const FALLBACK_PAUSE_MS = 5 * 3600_000;

export type TurnEvent =
  | { type: "meta"; threadId: number; messageId: number; turnId: string }
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "stopped"; reason: string }
  | { type: "paused"; reason: string; until?: Date }
  | { type: "error"; reason: string };

export interface TurnRequest {
  itemId: string;
  threadId?: number;
  question?: string;
  /** The user message whose answer is generated again (no new user row). */
  regenerateOf?: number;
}
export type TurnRefusal = Refusal | "unavailable" | "invalid";
export type TurnResult =
  | { state: "busy" }
  | { state: "refused"; refusal: TurnRefusal; until?: Date }
  | { state: "finished"; status: Exclude<MessageStatus, "streaming">; reason: ChatReason | null; threadId: number; messageId: number };

export { activeTurn, stopTurn };

export interface TurnDeps {
  now?: () => Date;
  readItem?: (env: Env, id: string, now: Date) => ItemResult;
  /** Tests inject the agent; production builds it from `chatQueryFor`. */
  agent?: ChatAgent;
  claudeExecutable?: string | null;
  /** Finds the CLI binary when `claudeExecutable` is not given; tests replace it. */
  resolveExecutable?: () => string | null;
  prompt?: { text: string };
  /** The request's abort signal (a lost connection). */
  signal?: AbortSignal;
  pollMs?: number;
  queryDeps?: QuerySourceDeps;
  log?: LogDeps;
  /** Tests inject the guard (a store that throws); production uses `chatAvailability`. */
  chatAvailability?: typeof chatAvailability;
  /** Tests inject the usage writer; production uses `recordCall`. */
  recordUsage?: typeof recordCall;
  recordPlan?: typeof recordPlanReadings;
}

/**
 * The one engine operation behind a chat turn: guards, thread and rows, the agent stream, a fixed end reason. One
 * turn per process; a limit reply writes the pause and is never retried.
 */
export async function runChatTurn(env: Env, req: TurnRequest, emit: (e: TurnEvent) => void, deps: TurnDeps = {}): Promise<TurnResult> {
  const turn = beginTurn();
  if (!turn) {
    logTurn("busy", "reason=busy", deps.log);
    return { state: "busy" };
  }
  try {
    const words: { extra: string; cause: string; tokens?: number | null } = { extra: "", cause: "none" };
    const result = await execute(turn, env, req, (e) => {
      try {
        emit(e);
      } catch {
        // the client is gone; the turn still ends and is stored
      }
    }, deps, words);
    if (result.state === "finished") logTurn(result.status, `reason=${result.reason ?? "none"}${words.extra} cause=${words.cause}${tokensWord(words.tokens ?? null)}`, deps.log);
    else if (result.state === "refused") logTurn("refused", `reason=${result.refusal}`, deps.log);
    return result;
  } finally {
    clearTurn();
  }
}

/** One `portal: chat_turn=<status> reason=<fixed word> [cause=<fixed word>]` line per turn: never the question, the answer or an error text. */
function logTurn(status: string, detail: string, log?: LogDeps): void {
  portalLog(`chat_turn=${status}`, { detail, dedup: false }, log);
}

function refuse(emit: (e: TurnEvent) => void, refusal: TurnRefusal, until?: Date): TurnResult {
  if (refusal === "run_active" || refusal === "window" || refusal === "paused" || refusal === "budget" || refusal === "pool_day" || refusal === "pool_thread") {
    emit({ type: "paused", reason: refusal, ...(until ? { until } : {}) });
  } else {
    emit({ type: "error", reason: refusal });
  }
  return { state: "refused", refusal, ...(until ? { until } : {}) };
}

/** The fixed log word of an end we decided by our own abort (OB-147); `reason=` and the stored values stay as they are. */
const END_CAUSE: Readonly<Record<string, string>> = { error: "timeout", run_active: "run_active", disconnected: "disconnected", stopped: "stopped" };

async function execute(turn: Active, env: Env, req: TurnRequest, emit: (e: TurnEvent) => void, deps: TurnDeps, words: { extra: string; cause: string; tokens?: number | null } = { extra: "", cause: "none" }): Promise<TurnResult> {
  const clock = deps.now ?? (() => new Date());
  const startedAt = clock();
  // A store that cannot be opened (newer than this code, corrupt, busy) is a refusal, not a throw (plan-review F4).
  try {
    settleStale(env, startedAt);
  } catch (e) {
    portalLog("chat_db=error", { error: e }, deps.log);
    return refuse(emit, "unavailable");
  }

  const found = (deps.readItem ?? ((e, id, n) => readItem(e, id, n)))(env, req.itemId, startedAt);
  if (found.state === "not_found") return refuse(emit, "no_context");
  if (found.state !== "ok") return refuse(emit, "unavailable");
  const item = found.item;

  const source = deps.agent ? null : chatQueryFor(env, deps.queryDeps);
  const fake = source?.mode === "fake";
  // Resolved once here and passed to both the guard and the agent: the SDK cannot find the binary on its own from
  // the copy Next traces into `.next/node_modules` ("Native CLI binary … not found").
  const claudeExecutable =
    deps.claudeExecutable !== undefined ? deps.claudeExecutable : fake ? null : (deps.resolveExecutable ?? resolveClaudeExecutable)();
  let avail;
  try {
    avail = (deps.chatAvailability ?? chatAvailability)(env, item, startedAt, { claudeExecutable, fake, log: deps.log });
  } catch (e) {
    portalLog(faultWord(e, "chat_db=error"), { error: e }, deps.log);
    return refuse(emit, "unavailable");
  }
  if (avail.state !== "ok") return refuse(emit, avail.state, avail.until);

  // Request shape, thread and history.
  let view: ThreadView | null = null;
  if (req.threadId !== undefined) {
    try {
      view = readThread(env, req.threadId, startedAt);
    } catch (e) {
      portalLog("chat_db=error", { error: e }, deps.log);
      return refuse(emit, "unavailable");
    }
    if (!view || view.thread.itemId !== req.itemId) return refuse(emit, "invalid");
    // The thread's own pool, before any row is written and before any agent is built.
    try {
      if (threadPoolRefusal(env, view.thread.id).state === "pool_thread") return refuse(emit, "pool_thread");
    } catch (e) {
      portalLog(faultWord(e, "chat_db=error"), { error: e }, deps.log);
      return refuse(emit, "unavailable");
    }
  }
  let question: string;
  let history: HistoryMessage[] = [];
  let userId: number | null = null;
  if (req.regenerateOf !== undefined) {
    const at = view?.turns.findIndex((t) => t.user.id === req.regenerateOf) ?? -1;
    if (!view || at < 0) return refuse(emit, "invalid");
    question = view.turns[at].user.content;
    history = historyFromTurns(view.turns.slice(0, at));
    userId = req.regenerateOf;
  } else {
    question = (req.question ?? "").trim();
    if (!question) return refuse(emit, "invalid");
    if (view) history = historyFromTurns(view.turns);
  }

  let input: { systemPrompt: string; prompt: string };
  try {
    const prompt = deps.prompt ?? { text: readFileSync(PROMPT_PATH, "utf8") };
    input = buildChatInput(item, history, question, prompt);
  } catch (e) {
    if (e instanceof ChatContextError) return refuse(emit, "no_context");
    throw e;
  }
  const agent =
    deps.agent ??
    (source ? createChatAgent({ query: source.query, claudeExecutable: claudeExecutable ?? null, env: childEnv(env) }) : null);
  if (!agent) return refuse(emit, "disabled");

  const threadId =
    view?.thread.id ?? createThread(env, req.itemId, question.replace(/\s+/g, " ").trim().slice(0, TITLE_CHARS), clock());
  if (userId === null) userId = appendUserMessage(env, threadId, question, clock());
  const messageId = startAssistantMessage(env, threadId, userId, CHAT_MODEL, clock());
  emit({ type: "meta", threadId, messageId, turnId: turn.id });

  // Abort sources: the caller's signal, the turn limit and the run-active marker (stopTurn is the fourth).
  const onSignal = () => end(turn, "interrupted", "disconnected");
  if (deps.signal?.aborted) onSignal();
  else deps.signal?.addEventListener("abort", onSignal, { once: true });
  const maxTimer = setTimeout(() => end(turn, "error", "error"), TURN_MAX_MS);
  const poll = setInterval(() => {
    if (runActiveMarker(env, clock(), deps.log)) end(turn, "paused", "run_active");
  }, deps.pollMs ?? POLL_MS);

  let text = "";
  let lastPersist = clock().getTime();
  let expired = false;
  const onDelta = (t: string) => {
    if (expired) return; // a generator that ignored its abort cannot write after the deadline
    text += t;
    emit({ type: "delta", text: t });
    const n = clock().getTime();
    if (n - lastPersist < PERSIST_EVERY_MS) return;
    lastPersist = n;
    try {
      updateAssistantContent(env, messageId, text, clock());
    } catch {
      // best effort; the final write below is the one that counts
    }
  };

  const usage = bindUsage(env, { source: "chat", model: CHAT_MODEL, itemId: req.itemId, threadId, messageId, turnId: turn.id }, { now: clock, log: deps.log, record: deps.recordUsage });
  const plan = bindPlan(env, "chat", { now: clock, log: deps.log, record: deps.recordPlan });
  let outcome: ChatOutcome;
  try {
    outcome = await withDeadline(agent({ ...input, signal: turn.controller.signal, onDelta, onUsage: usage.onUsage, onPlan: plan.onPlan }), TURN_MAX_MS + DEADLINE_GRACE_MS, () => {
      expired = true;
      end(turn, "error", "error");
      return { kind: "error", text, reason: "deadline", cause: "deadline" };
    });
  } catch (e) {
    outcome = { kind: "error", text, reason: e instanceof Error ? e.name : "error", cause: thrownCause(e) };
  } finally {
    clearTimeout(maxTimer);
    clearInterval(poll);
    deps.signal?.removeEventListener("abort", onSignal);
  }

  words.tokens = usage.tokens();
  const finish = (status: Exclude<MessageStatus, "streaming">, reason: ChatReason | null): TurnResult => {
    finishAssistantMessage(env, messageId, status, reason, outcome.text, clock());
    return { state: "finished", status, reason, threadId, messageId };
  };

  words.cause = outcome.cause ?? "none";
  // An abort of ours decides the end of a turn the agent reported as stopped or failed; a limit or a complete reply wins.
  if (turn.end && (outcome.kind === "stopped" || outcome.kind === "error")) {
    const { status, reason } = turn.end;
    words.cause = outcome.cause === "deadline" ? "deadline" : (END_CAUSE[reason] ?? "none");
    const result = finish(status, reason);
    if (reason === "run_active") emit({ type: "paused", reason });
    else if (reason === "error") emit({ type: "error", reason });
    else emit({ type: "stopped", reason });
    return result;
  }
  switch (outcome.kind) {
    case "complete": {
      words.extra = limitWords(outcome);
      const result = finish("complete", null);
      emit({ type: "done" });
      return result;
    }
    case "limit": {
      const until = outcome.resetsAt ?? new Date(clock().getTime() + FALLBACK_PAUSE_MS);
      words.extra = limitWords(outcome, until);
      // The pause first (a throw finishing the row still leaves it); a failed pause write is logged and the row still ends.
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
      const result = finish("error", "auth");
      emit({ type: "error", reason: "auth" });
      return result;
    }
    case "stopped": {
      const result = finish("stopped", "stopped");
      emit({ type: "stopped", reason: "stopped" });
      return result;
    }
    default: {
      const result = finish("error", "error");
      emit({ type: "error", reason: "error" });
      return result;
    }
  }
}
