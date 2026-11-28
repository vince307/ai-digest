import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readThread, setPause, settleStale, TURN_MAX_MS } from "../db/chat";
import { createShare, finishGeneration, settleStaleShares, updateGenerating, type ShareLanguage } from "../db/share";
import { portalLog } from "../portal/log";
import { readItem } from "../status/items";
import { CHAT_MODEL, thrownCause, childEnv, createChatAgent, limitWords, type ChatOutcome } from "./agent";
import { ChatContextError } from "./context";
import { activeTurn, beginTurn, clearTurn, endTurn as end, stopTurn, type Active } from "./active-turn";
import { DEADLINE_GRACE_MS, withDeadline } from "./deadline";
import { chatAvailability, faultWord, resolveClaudeExecutable, runActiveMarker, type Refusal } from "./guards";
import { chatQueryFor } from "./query-source";
import { bindPlan, bindUsage, tokensWord } from "../usage/record";
import { buildShareInput, completeAnswers, parseShareReply, ShareContextError } from "./share-input";
import type { TurnDeps } from "./turn";

type Env = Record<string, string | undefined>;

const PROMPT_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "prompts", "share.md");
const PERSIST_EVERY_MS = 1000;
const POLL_MS = 15_000;
const FALLBACK_PAUSE_MS = 5 * 3600_000;

export type ShareEvent =
  | { type: "meta"; shareId: number; turnId: string }
  | { type: "delta"; text: string }
  | { type: "done"; shareId: number }
  | { type: "stopped"; reason: string }
  | { type: "paused"; reason: string; until?: Date }
  | { type: "error"; reason: string };
export interface ShareRequest {
  itemId: string;
  threadId: number;
  language: ShareLanguage;
}
export type ShareRefusal = Refusal | "unavailable" | "invalid" | "no_answer";
export type ShareResult =
  | { state: "busy" }
  | { state: "refused"; refusal: ShareRefusal; until?: Date }
  | { state: "finished"; status: "draft" | "generation_failed"; reason: string | null; shareId: number };
/** The same injection points as a chat turn. */
export type ShareDeps = TurnDeps;

export { activeTurn, stopTurn };

/**
 * The chat turn's sibling: same slot, same guards, same adapter, its own prompt and rows. `share.db` is created by
 * `createShare` only, after every refusal; a limit reply writes the chat pause and is never retried.
 */
export async function runShareGeneration(env: Env, req: ShareRequest, emit: (e: ShareEvent) => void, deps: ShareDeps = {}): Promise<ShareResult> {
  const turn = beginTurn();
  if (!turn) {
    logShare("busy", "reason=busy", deps);
    return { state: "busy" };
  }
  try {
    const words: { extra: string; cause: string; tokens?: number | null } = { extra: "", cause: "none" };
    const result = await execute(turn, env, req, (e) => {
      try {
        emit(e);
      } catch {
        // the client is gone; the generation still ends and is stored
      }
    }, deps, words);
    if (result.state === "finished") logShare(result.status === "draft" ? "draft" : "failed", `reason=${result.reason ?? "none"}${words.extra} cause=${words.cause}${tokensWord(words.tokens ?? null)}`, deps);
    else if (result.state === "refused") logShare("refused", `reason=${result.refusal}`, deps);
    return result;
  } finally {
    clearTurn();
  }
}

/** One `portal: share_generate=<draft|failed|refused|busy> reason=<fixed word>` line: never a subject, text or error message. */
function logShare(outcome: string, detail: string, deps: ShareDeps): void {
  portalLog(`share_generate=${outcome}`, { detail, dedup: false }, deps.log);
}

function refuse(emit: (e: ShareEvent) => void, refusal: ShareRefusal, until?: Date): ShareResult {
  if (refusal === "run_active" || refusal === "window" || refusal === "paused" || refusal === "budget" || refusal === "pool_day" || refusal === "pool_thread") {
    emit({ type: "paused", reason: refusal, ...(until ? { until } : {}) });
  } else {
    emit({ type: "error", reason: refusal });
  }
  return { state: "refused", refusal, ...(until ? { until } : {}) };
}

/** The fixed log word of an end we decided by our own abort (OB-147); `reason=` and the stored values stay as they are. */
const END_CAUSE: Readonly<Record<string, string>> = { error: "timeout", run_active: "run_active", disconnected: "disconnected", stopped: "stopped" };

async function execute(turn: Active, env: Env, req: ShareRequest, emit: (e: ShareEvent) => void, deps: ShareDeps, words: { extra: string; cause: string; tokens?: number | null } = { extra: "", cause: "none" }): Promise<ShareResult> {
  const clock = deps.now ?? (() => new Date());
  const startedAt = clock();
  // Both settlers are existence-gated: neither creates a file. A store that cannot be opened is a refusal.
  try {
    settleStale(env, startedAt);
  } catch (e) {
    portalLog("chat_db=error", { error: e }, deps.log);
    return refuse(emit, "unavailable");
  }
  try {
    settleStaleShares(env, startedAt);
  } catch (e) {
    portalLog("share_db=error", { error: e }, deps.log);
    return refuse(emit, "unavailable");
  }

  const found = (deps.readItem ?? ((e, id, n) => readItem(e, id, n)))(env, req.itemId, startedAt);
  if (found.state === "not_found") return refuse(emit, "no_context");
  if (found.state !== "ok") return refuse(emit, "unavailable");
  const item = found.item;

  const source = deps.agent ? null : chatQueryFor(env, deps.queryDeps);
  const fake = source?.mode === "fake";
  // Resolved here for the guard and the agent alike (see turn.ts: the SDK cannot find the binary on its own).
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

  let view;
  try {
    view = readThread(env, req.threadId, startedAt);
  } catch (e) {
    portalLog("chat_db=error", { error: e }, deps.log);
    return refuse(emit, "unavailable");
  }
  if (!view || view.thread.itemId !== req.itemId) return refuse(emit, "invalid");

  let input: { systemPrompt: string; prompt: string };
  try {
    const prompt = deps.prompt ?? { text: readFileSync(PROMPT_PATH, "utf8") };
    input = buildShareInput(item, completeAnswers(view.turns), req.language, prompt);
  } catch (e) {
    if (e instanceof ShareContextError) return refuse(emit, "no_answer");
    if (e instanceof ChatContextError) return refuse(emit, "no_context");
    throw e;
  }
  const agent =
    deps.agent ??
    (source ? createChatAgent({ query: source.query, claudeExecutable: claudeExecutable ?? null, env: childEnv(env) }) : null);
  if (!agent) return refuse(emit, "disabled");

  // The first write to share.db: every refusal above wrote nothing.
  const shareId = createShare(env, { itemId: req.itemId, threadId: req.threadId, language: req.language, model: CHAT_MODEL }, clock());
  emit({ type: "meta", shareId, turnId: turn.id });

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
    if (expired) return;
    text += t;
    emit({ type: "delta", text: t });
    const n = clock().getTime();
    if (n - lastPersist < PERSIST_EVERY_MS) return;
    lastPersist = n;
    try {
      updateGenerating(env, shareId, text, clock());
    } catch {
      // best effort; the final write below is the one that counts
    }
  };

  const usage = bindUsage(env, { source: "share", model: CHAT_MODEL, itemId: req.itemId, threadId: req.threadId, shareId, turnId: turn.id }, { now: clock, log: deps.log, record: deps.recordUsage });
  const plan = bindPlan(env, "share", { now: clock, log: deps.log, record: deps.recordPlan });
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
  const fail = (reason: string): ShareResult => {
    finishGeneration(env, shareId, { status: "generation_failed", reason, subject: "", markdown: outcome.text }, clock());
    return { state: "finished", status: "generation_failed", reason, shareId };
  };

  words.cause = outcome.cause ?? "none";
  if (turn.end && (outcome.kind === "stopped" || outcome.kind === "error")) {
    const { reason } = turn.end;
    words.cause = outcome.cause === "deadline" ? "deadline" : (END_CAUSE[reason] ?? "none");
    const result = fail(reason);
    if (reason === "run_active") emit({ type: "paused", reason });
    else if (reason === "error") emit({ type: "error", reason });
    else emit({ type: "stopped", reason });
    return result;
  }
  switch (outcome.kind) {
    case "complete": {
      words.extra = limitWords(outcome);
      const parsed = parseShareReply(outcome.text, item.title);
      if (!parsed.markdown) {
        const result = fail("error");
        emit({ type: "error", reason: "error" });
        return result;
      }
      finishGeneration(env, shareId, { status: "draft", reason: null, ...parsed }, clock());
      emit({ type: "done", shareId });
      return { state: "finished", status: "draft", reason: null, shareId };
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
      const result = fail("limit");
      emit({ type: "paused", reason: "limit", until });
      return result;
    }
    case "auth": {
      const result = fail("auth");
      emit({ type: "error", reason: "auth" });
      return result;
    }
    case "stopped": {
      const result = fail("stopped");
      emit({ type: "stopped", reason: "stopped" });
      return result;
    }
    default: {
      const result = fail("error");
      emit({ type: "error", reason: "error" });
      return result;
    }
  }
}
