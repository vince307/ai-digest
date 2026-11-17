import type { query } from "@anthropic-ai/claude-agent-sdk";
import {
  API_KEY_SOURCES,
  assistantCause,
  AUTH_ERRORS,
  CHILD_ENV_NAMES,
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

export interface PreviewAgentInput {
  systemPrompt: string;
  message: string;
  model: string;
  signal: AbortSignal;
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

  return async (input) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (input.signal.aborted) controller.abort();
    else input.signal.addEventListener("abort", abort, { once: true });

    let model = input.model;
    let lastStderrTag: string | null = null;
    let assistantError: string | undefined;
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
          const info = m.rate_limit_info;
          seenType = toLimitType(info.rateLimitType);
          if (info.status === "rejected") return limit("rate limit rejected", info.resetsAt, "rejected");
          if (info.status === "allowed_warning") limitWarning = seenType;
        } else if (m.type === "assistant") {
          if (m.error) assistantError = m.error;
        } else if (m.type === "result") {
          const status = "api_error_status" in m ? m.api_error_status : undefined;
          if (m.is_error || m.subtype !== "success") {
            const detail = "result" in m && typeof m.result === "string" ? oneLine(m.result) : "";
            const cause = assistantError ? assistantCause(assistantError) : (statusCause(status) ?? "other");
            const reason = `api error status=${status ?? "-"}${detail ? `: ${detail}` : ""}`;
            if ((assistantError && AUTH_ERRORS.has(assistantError)) || (!assistantError && (status === 401 || status === 403))) {
              return { kind: "auth", reason, cause };
            }
            if (assistantError === "rate_limit" || (!assistantError && status === 429)) return limit(reason, undefined, cause);
            return { kind: "error", reason, cause };
          }
          const parsed = summarySchema.safeParse(m.structured_output);
          if (!parsed.success) return { kind: "error", reason: "invalid structured output", cause: "invalid_output" };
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
  };
}
