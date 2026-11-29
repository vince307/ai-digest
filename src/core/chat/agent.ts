import type { query } from "@anthropic-ai/claude-agent-sdk";
import { scrubUserinfo } from "../transcripts/types";
import { parsePlanEvent, type PlanRecorder } from "../usage/plan";
import { accumulateStream, usageOfResult, usageOfStream, type CallOutcome, type CallUsage, type StreamSample, type UsageRecorder } from "../usage/extract";

/** One pinned model for the engine and the chat. */
export const CHAT_MODEL = "claude-sonnet-5-5";

export type ChildEnv = Record<string, string>;
export const LIMIT_TYPES = [
  "five_hour",
  "seven_day",
  "seven_day_opus",
  "seven_day_sonnet",
  "seven_day_overage_included",
  "overage",
  "other",
] as const;
export type LimitType = (typeof LIMIT_TYPES)[number];
export const toLimitType = (v: unknown): LimitType =>
  (LIMIT_TYPES as readonly unknown[]).includes(v) ? (v as LimitType) : "other";

/** The optional journal words of an outcome: closed-set values and an ISO instant, never free text. */
export function limitWords(outcome: Pick<ChatOutcome, "kind" | "limitType" | "limitWarning">, until?: Date): string {
  if (outcome.kind === "limit")
    return ` limit_type=${outcome.limitType ?? "other"}${until ? ` until=${until.toISOString()}` : ""}`;
  if (outcome.limitWarning) return ` limit_status=allowed_warning limit_type=${outcome.limitWarning}`;
  return "";
}

/**
 * The fixed cause word of an outcome for the journal: a closed vocabulary derived from the path taken (an enum word, a
 * status number, an exit code), never from a message, a result text or stderr.
 */
export type ChatCause = string;
const ASSISTANT_ERRORS = new Set([
  "authentication_failed",
  "oauth_org_not_allowed",
  "account_on_hold",
  "verification_required",
  "billing_error",
  "rate_limit",
  "overloaded",
  "invalid_request",
  "model_not_found",
  "server_error",
  "unknown",
  "max_output_tokens",
  "cloud_credential_error",
]);
export const assistantCause = (e: string): ChatCause => (ASSISTANT_ERRORS.has(e) ? e : "other");
export const statusCause = (s: unknown): ChatCause | null =>
  typeof s === "number" && Number.isInteger(s) && s >= 100 && s <= 999 ? `status_${s}` : null;

/** The child-exit cause from the fields the SDK sets on its process-exit error (`errorClass`, `exitCode`, `signal`). */
export function thrownCause(err: unknown, opts: { sdkMessage?: boolean } = {}): ChatCause {
  const e = err as { errorClass?: unknown; exitCode?: unknown; signal?: unknown } | null;
  if (e && typeof e === "object") {
    if (
      e.errorClass === "process_exited_nonzero" &&
      typeof e.exitCode === "number" &&
      Number.isInteger(e.exitCode) &&
      e.exitCode >= 0 &&
      e.exitCode <= 999
    )
      return `exited_${e.exitCode}`;
    if (
      e.errorClass === "process_killed_by_signal" &&
      typeof e.signal === "string" &&
      /^SIG[A-Z0-9]{1,8}$/.test(e.signal)
    )
      return `signal_${e.signal}`;
    // Any other SDK error class (`executable_launch_failed`, `initialize_timeout`, `error_result`, …) is a closed enum word.
    if (typeof e.errorClass === "string" && /^[a-z_]{1,40}$/.test(e.errorClass)) return `class_${e.errorClass}`;
    // A Node system error (spawn ENOENT, E2BIG, EACCES …) names its code; never its message or path.
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string" && /^E[A-Z0-9_]{1,40}$/.test(code)) return `code_${code}`;
    // Otherwise the error's class name (TypeError, SyntaxError, AbortError …): a code identifier, never the message.
    const name = (e as { name?: unknown }).name;
    if (typeof name === "string" && /^[A-Z][A-Za-z0-9]{1,40}$/.test(name) && name !== "Error") return `name_${name}`;
    // A plain Error from the SDK call only (opts.sdkMessage): the leading letters-only words of its message (`Query closed before response` →
    // msg_query_closed_before_response). They stop at the first digit, path, quote or symbol, so no value, path,
    // address or token can pass; at most six words.
    const words = opts.sdkMessage
      ? /^[A-Za-z]{1,20}(?: [A-Za-z]{1,20}){0,5}(?=$|[ .,:;!?])/.exec(
          String((e as { message?: unknown }).message ?? ""),
        )
      : null;
    if (words) return `msg_${words[0].toLowerCase().replace(/ /g, "_")}`;
  }
  return "query_failed";
}

/** The `[claude-code:<tag>]` tag of a CLI stderr line, a closed word; never the rest of the line. */
export function stderrTag(chunk: string): string | null {
  const m = /\[claude-code:([a-z0-9_]{1,40})\]/.exec(chunk);
  return m ? m[1] : null;
}

/** A cause with the last CLI stderr tag appended (`class_error_result/unrecognized_model`), for failures only. */
const withTag = (cause: ChatCause, tag: string | null): ChatCause => (tag ? `${cause}/${tag}` : cause);

export interface ChatOutcome {
  kind: "complete" | "stopped" | "limit" | "auth" | "error";
  text: string;
  resetsAt?: Date;
  /** Which window a rejected limit belongs to (closed set; `other` when unknown). */
  limitType?: LimitType;
  /** An `allowed_warning` was seen during the call; the call itself went on. */
  limitWarning?: LimitType;
  /** A one-line, bounded description for the journal; never shown to the owner and never stored. */
  reason: string;
  /** One fixed word for the journal (`ChatCause`); `none` for complete and stopped, absent only in test doubles. */
  cause?: ChatCause;
}
export interface ChatAgentInput {
  systemPrompt: string;
  prompt: string;
  signal: AbortSignal;
  onDelta(text: string): void;
  /** Called once per call with its numbers (`full` from the result, else a `partial` stream sample or `none`); never throws into the call. */
  onUsage?: UsageRecorder;
  /** Called with the plan windows of every `rate_limit_event` the call saw, before the status is handled; a fault in it never changes an outcome. */
  onPlan?: PlanRecorder;
}
export type ChatAgent = (input: ChatAgentInput) => Promise<ChatOutcome>;

// The only names the Claude child may see: `Options.env` replaces the child's environment, so SMTP_PASS and the other
// portal secrets never reach it.
export const CHILD_ENV_NAMES = [
  "CLAUDE_CODE_OAUTH_TOKEN",
  "HOME",
  "CLAUDE_CONFIG_DIR",
  "PATH",
  "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC",
] as const;
const DEFAULT_HOME = "/tmp/claude-home";
const DEFAULT_PATH = "/usr/local/bin:/usr/bin:/bin";

/** The child's environment built from the portal's: the token (when set) and tmpfs-friendly defaults for the rest. */
export function childEnv(source: Record<string, string | undefined>): ChildEnv {
  const home = source.HOME?.trim() || DEFAULT_HOME;
  const env: ChildEnv = {
    HOME: home,
    CLAUDE_CONFIG_DIR: source.CLAUDE_CONFIG_DIR?.trim() || `${home}/.claude`,
    PATH: source.PATH?.trim() || DEFAULT_PATH,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  };
  const token = source.CLAUDE_CODE_OAUTH_TOKEN?.trim();
  if (token) env.CLAUDE_CODE_OAUTH_TOKEN = token;
  return env;
}

// A call that would be billed to an API key is aborted (same denylist as the summarise adapter).
export const API_KEY_SOURCES = new Set([
  "ANTHROPIC_API_KEY",
  "apiKeyHelper",
  "/login managed key",
  "user",
  "project",
  "org",
  "temporary",
]);
export const AUTH_ERRORS = new Set([
  "authentication_failed",
  "oauth_org_not_allowed",
  "billing_error",
  "account_on_hold",
  "verification_required",
  "cloud_credential_error",
]);
// A `success` result that still ended a cut or refused answer (`stop_reason` of the result message, sdk.d.ts).
const BAD_STOP_REASONS = new Set(["max_tokens", "model_context_window_exceeded", "refusal"]);

/**
 * A `success` result is not always a complete answer: the last assistant message may carry an `error`, the stop reason
 * may be a cut or a refusal, and the text may be empty. Null when none applies. `lastError` is the `error` of the LAST
 * assistant message (an error-free later message clears it); the words go through the `is_error` branch's mapping.
 */
export function failedSuccess(p: { lastError?: string; stopReason: unknown; text?: string }): { kind: "auth" | "limit" | "error"; cause: ChatCause } | null {
  if (p.lastError) {
    const cause = assistantCause(p.lastError);
    if (AUTH_ERRORS.has(p.lastError)) return { kind: "auth", cause };
    if (p.lastError === "rate_limit") return { kind: "limit", cause };
    return { kind: "error", cause };
  }
  if (typeof p.stopReason === "string" && BAD_STOP_REASONS.has(p.stopReason)) return { kind: "error", cause: `stop_${p.stopReason}` };
  if (p.text !== undefined && p.text === "") return { kind: "error", cause: "empty" };
  return null;
}
const FALLBACK_RESET_MS = 5 * 3600_000;
const MAX_RESET_MS = 8 * 86_400_000;
const REASON_MAX = 300;

export const oneLine = (text: string, max = REASON_MAX): string =>
  scrubUserinfo(text).replace(/\s+/g, " ").trim().slice(0, max);

/** A number below 1e12 is epoch seconds, otherwise milliseconds; unusable values fall back to now + 5 h. */
export function parseResetsAt(value: unknown, now: Date): Date {
  const fallback = new Date(now.getTime() + FALLBACK_RESET_MS);
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const at = value < 1e12 ? value * 1000 : value;
  if (at <= now.getTime() || at - now.getTime() > MAX_RESET_MS) return fallback;
  return new Date(at);
}

/**
 * The chat adapter: one `query` call per turn, text deltas to `onDelta`, a classified outcome. It never retries:
 * a limit, an auth failure and every other failure end the call at once.
 */
export function createChatAgent(deps: {
  query: typeof query;
  claudeExecutable: string | null;
  env: ChildEnv;
  now?: () => Date;
}): ChatAgent {
  const now = deps.now ?? (() => new Date());
  const env: Record<string, string> = {};
  for (const name of CHILD_ENV_NAMES) {
    const v = deps.env[name];
    if (v !== undefined) env[name] = v;
  }

  const NO_USAGE: CallUsage = { measured: "none", model: null, input: null, output: null, cacheRead: null, cacheCreation: null, costUsd: null, numTurns: null, durationMs: null, isError: null, subtype: null };
  const callOutcome = (o: ChatOutcome): CallOutcome =>
    o.kind === "stopped" ? "aborted" : o.kind === "limit" ? "limit" : o.kind === "auth" ? "auth" : o.kind === "complete" ? "ok" : o.cause === "no_result" ? "no_result" : "thrown";

  return async (input) => {
    // Exactly one row per call: the result's numbers, else the stream sample at the end, else none. A fault in the recorder is ignored.
    let sample: StreamSample | null = null;
    let recorded = false;
    const record = (u: CallUsage, outcome: CallOutcome) => {
      if (recorded) return;
      recorded = true;
      try {
        input.onUsage?.({ ...u, outcome });
      } catch {
        // ignored on purpose: a store fault never changes the turn
      }
    };
    const outcome = await run(input, (m) => (sample = accumulateStream(sample, m)), record);
    if (!recorded) record(sample ? usageOfStream(sample) : NO_USAGE, callOutcome(outcome));
    return outcome;
  };

  async function run(input: ChatAgentInput, onStream: (event: unknown) => void, record: (u: CallUsage, outcome: CallOutcome) => void): Promise<ChatOutcome> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (input.signal.aborted) controller.abort();
    else input.signal.addEventListener("abort", abort, { once: true });

    let text = "";
    let lastStderrTag: string | null = null;
    let assistantError: string | undefined;
    let lastAssistantError: string | undefined;
    const stopped = (): ChatOutcome => ({ kind: "stopped", text, reason: "aborted", cause: "none" });
    let limitWarning: LimitType | undefined;
    let seenType: LimitType | undefined;
    const limit = (reason: string, resetsAt: unknown, cause: ChatCause): ChatOutcome => ({
      kind: "limit",
      text,
      cause,
      resetsAt: parseResetsAt(resetsAt, now()),
      reason,
      limitType: seenType ?? "other",
    });

    try {
      const options = {
        systemPrompt: input.systemPrompt,
        tools: [],
        settingSources: [],
        strictMcpConfig: true,
        persistSession: false,
        maxTurns: 1,
        includePartialMessages: true,
        model: CHAT_MODEL,
        abortController: controller,
        env,
        // Only the fixed `[claude-code:<tag>]` word of a stderr line is kept, for the journal cause of a failure.
        stderr: (chunk: string) => {
          const tag = stderrTag(chunk);
          if (tag) lastStderrTag = tag;
        },
        ...(deps.claudeExecutable ? { pathToClaudeCodeExecutable: deps.claudeExecutable } : {}),
      };
      for await (const m of deps.query({ prompt: input.prompt, options })) {
        if (controller.signal.aborted) return stopped();
        if (m.type === "system" && m.subtype === "init") {
          if (API_KEY_SOURCES.has(m.apiKeySource)) {
            return {
              kind: "auth",
              text,
              reason: `the call would use an API key (apiKeySource=${m.apiKeySource})`,
              cause: "api_key_source",
            };
          }
        } else if (m.type === "stream_event") {
          const e = m.event;
          onStream(e);
          if (e.type === "content_block_delta" && e.delta.type === "text_delta" && e.delta.text) {
            text += e.delta.text;
            input.onDelta(e.delta.text);
          }
        } else if (m.type === "rate_limit_event") {
          try {
            const { readings, unparsed } = parsePlanEvent(m.rate_limit_info);
            if (readings.length > 0 || unparsed > 0) input.onPlan?.(readings, { unparsed });
          } catch {
            // a recorder fault never changes an outcome
          }
          const info = m.rate_limit_info;
          seenType = toLimitType(info.rateLimitType);
          // Only a rejected limit ends the turn; a warning is remembered and the call goes on (owner decision 2026-11-16).
          if (info.status === "rejected") return limit("rate limit rejected", info.resetsAt, "rejected");
          if (info.status === "allowed_warning") limitWarning = seenType;
        } else if (m.type === "assistant") {
          if (m.error) assistantError = m.error;
          lastAssistantError = m.error ?? undefined;
        } else if (m.type === "result") {
          const usage = usageOfResult(m);
          const status = "api_error_status" in m ? m.api_error_status : undefined;
          if (m.is_error || m.subtype !== "success") {
            const detail = "result" in m && typeof m.result === "string" ? oneLine(m.result) : "";
            const cause = assistantError ? assistantCause(assistantError) : (statusCause(status) ?? "other");
            const reason = `api error status=${status ?? "-"}${detail ? `: ${detail}` : ""}`;
            if (
              (assistantError && AUTH_ERRORS.has(assistantError)) ||
              (!assistantError && (status === 401 || status === 403))
            ) {
              record(usage, "auth");
              return { kind: "auth", text, reason, cause };
            }
            if (assistantError === "rate_limit" || (!assistantError && status === 429)) {
              record(usage, "limit");
              return limit(reason, undefined, cause);
            }
            record(usage, "error_result");
            return { kind: "error", text, reason, cause };
          }
          if (!text && typeof m.result === "string") text = m.result;
          const bad = failedSuccess({ lastError: lastAssistantError, stopReason: "stop_reason" in m ? m.stop_reason : undefined, text });
          if (bad) {
            const reason = `success result not complete: ${bad.cause}`;
            if (bad.kind === "auth") {
              record(usage, "auth");
              return { kind: "auth", text, reason, cause: bad.cause };
            }
            if (bad.kind === "limit") {
              record(usage, "limit");
              return limit(reason, undefined, bad.cause);
            }
            record(usage, "error_result");
            return { kind: "error", text, reason, cause: bad.cause };
          }
          record(usage, "ok");
          return { kind: "complete", text, reason: "", cause: "none", ...(limitWarning ? { limitWarning } : {}) };
        }
      }
      if (controller.signal.aborted) return stopped();
      if (assistantError === "rate_limit") return limit("rate limit", undefined, "rate_limit");
      return { kind: "error", text, reason: "no result message", cause: "no_result" };
    } catch (err) {
      if (controller.signal.aborted) return stopped();
      return {
        kind: "error",
        text,
        reason: `query failed: ${oneLine(err instanceof Error ? err.message : String(err))}`,
        cause: withTag(thrownCause(err, { sdkMessage: true }), lastStderrTag),
      };
    } finally {
      input.signal.removeEventListener("abort", abort);
      // An early return (limit, auth) leaves the child running until the generator is closed: abort it.
      controller.abort();
    }
  }
}
