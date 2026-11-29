import type { query } from "@anthropic-ai/claude-agent-sdk";
import {
  API_KEY_SOURCES,
  assistantCause,
  AUTH_ERRORS,
  CHILD_ENV_NAMES,
  failedSuccess,
  oneLine,
  parseResetsAt,
  statusCause,
  stderrTag,
  thrownCause,
  toLimitType,
  type ChatCause,
  type ChildEnv,
  type LimitType,
} from "../chat/agent";
import { cliJsonSchema } from "../summarise/agent";
import { summarySchema, type Summary } from "../summarise/schema";
import { parsePlanEvent, type PlanRecorder } from "../usage/plan";
import { usageOfResult, type CallOutcome, type CallUsage, type UsageRecorder } from "../usage/extract";

export interface PreviewAgentInput {
  systemPrompt: string;
  message: string;
  model: string;
  signal: AbortSignal;
  /** Called once per call: the result's numbers, else `none`; never throws into the call. */
  onUsage?: UsageRecorder;
  /** The plan windows of every `rate_limit_event`, before the status is handled; a fault in it never changes an outcome. */
  onPlan?: PlanRecorder;
}
export type PreviewOutcome =
  | { kind: "complete"; summary: Summary; model: string; limitWarning?: LimitType }
  | {
      kind: "stopped" | "limit" | "auth" | "error";
      /** A bounded line for the journal's author only; never shown, never stored. */
      reason: string;
      /** One fixed word for the journal. */
      cause: ChatCause;
      limitType?: LimitType;
      resetsAt?: Date;
      limitWarning?: LimitType;
    };
export type PreviewAgent = (input: PreviewAgentInput) => Promise<PreviewOutcome>;

/**
 * The preview adapter: the chat adapter's shape (one `query` call, abort, executable path, limit events, API-key
 * sources refused, never a retry) with the summariser's output contract (`json_schema`, `summarySchema`).
 */
export function createPreviewAgent(deps: {
  query: typeof query;
  claudeExecutable: string | null;
  env: ChildEnv;
  now?: () => Date;
}): PreviewAgent {
  const now = deps.now ?? (() => new Date());
  const env: Record<string, string> = {};
  for (const name of CHILD_ENV_NAMES) {
    const v = deps.env[name];
    if (v !== undefined) env[name] = v;
  }

  const NO_USAGE: CallUsage = { measured: "none", model: null, input: null, output: null, cacheRead: null, cacheCreation: null, costUsd: null, numTurns: null, durationMs: null, isError: null, subtype: null };
  const callOutcome = (o: PreviewOutcome): CallOutcome =>
    o.kind === "stopped" ? "aborted" : o.kind === "limit" ? "limit" : o.kind === "auth" ? "auth" : o.kind === "complete" ? "ok" : o.cause === "no_result" ? "no_result" : o.cause === "invalid_output" ? "invalid" : "thrown";

  return async (input) => {
    let recorded = false;
    const record = (u: CallUsage, outcome: CallOutcome) => {
      if (recorded) return;
      recorded = true;
      try {
        input.onUsage?.({ ...u, outcome });
      } catch {
        // ignored on purpose: a store fault never changes the preview
      }
    };
    const outcome = await run(input, record);
    if (!recorded) record(NO_USAGE, callOutcome(outcome));
    return outcome;
  };

  async function run(input: PreviewAgentInput, record: (u: CallUsage, outcome: CallOutcome) => void): Promise<PreviewOutcome> {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (input.signal.aborted) controller.abort();
    else input.signal.addEventListener("abort", abort, { once: true });

    let model = input.model;
    let lastStderrTag: string | null = null;
    let assistantError: string | undefined;
    let lastAssistantError: string | undefined;
    let limitWarning: LimitType | undefined;
    let seenType: LimitType | undefined;
    const stopped = (): PreviewOutcome => ({ kind: "stopped", reason: "aborted", cause: "none" });
    const limit = (reason: string, resetsAt: unknown, cause: ChatCause): PreviewOutcome => ({
      kind: "limit",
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
        settings: { disableClaudeAiConnectors: true },
        persistSession: false,
        maxTurns: 5,
        model: input.model,
        outputFormat: { type: "json_schema" as const, schema: cliJsonSchema() },
        abortController: controller,
        env,
        stderr: (chunk: string) => {
          const tag = stderrTag(chunk);
          if (tag) lastStderrTag = tag;
        },
        ...(deps.claudeExecutable ? { pathToClaudeCodeExecutable: deps.claudeExecutable } : {}),
      };
      for await (const m of deps.query({ prompt: input.message, options })) {
        if (controller.signal.aborted) return stopped();
        if (m.type === "system" && m.subtype === "init") {
          if (API_KEY_SOURCES.has(m.apiKeySource)) {
            return { kind: "auth", reason: `the call would use an API key (apiKeySource=${m.apiKeySource})`, cause: "api_key_source" };
          }
          model = m.model;
        } else if (m.type === "rate_limit_event") {
          try {
            const { readings, unparsed } = parsePlanEvent(m.rate_limit_info);
            if (readings.length > 0 || unparsed > 0) input.onPlan?.(readings, { unparsed });
          } catch {
            // a recorder fault never changes an outcome
          }
          const info = m.rate_limit_info;
          seenType = toLimitType(info.rateLimitType);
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
            if ((assistantError && AUTH_ERRORS.has(assistantError)) || (!assistantError && (status === 401 || status === 403))) {
              record(usage, "auth");
              return { kind: "auth", reason, cause };
            }
            if (assistantError === "rate_limit" || (!assistantError && status === 429)) {
              record(usage, "limit");
              return limit(reason, undefined, cause);
            }
            record(usage, "error_result");
            return { kind: "error", reason, cause };
          }
          const bad = failedSuccess({ lastError: lastAssistantError, stopReason: "stop_reason" in m ? m.stop_reason : undefined });
          if (bad) {
            const reason = `success result not complete: ${bad.cause}`;
            if (bad.kind === "auth") {
              record(usage, "auth");
              return { kind: "auth", reason, cause: bad.cause };
            }
            if (bad.kind === "limit") {
              record(usage, "limit");
              return limit(reason, undefined, bad.cause);
            }
            record(usage, "error_result");
            return { kind: "error", reason, cause: bad.cause };
          }
          const parsed = summarySchema.safeParse(m.structured_output);
          if (!parsed.success) {
            record(usage, "invalid");
            return { kind: "error", reason: "invalid structured output", cause: "invalid_output" };
          }
          record(usage, "ok");
          return { kind: "complete", summary: parsed.data, model, ...(limitWarning ? { limitWarning } : {}) };
        }
      }
      if (controller.signal.aborted) return stopped();
      if (assistantError === "rate_limit") return limit("rate limit", undefined, "rate_limit");
      return { kind: "error", reason: "no result message", cause: "no_result" };
    } catch (err) {
      if (controller.signal.aborted) return stopped();
      return {
        kind: "error",
        reason: `query failed: ${oneLine(err instanceof Error ? err.message : String(err))}`,
        cause: `${thrownCause(err, { sdkMessage: true })}${lastStderrTag ? `/${lastStderrTag}` : ""}`,
      };
    } finally {
      input.signal.removeEventListener("abort", abort);
      controller.abort();
    }
  }
}
