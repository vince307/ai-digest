import type { query } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { scrubUserinfo } from "../transcripts/types";
import { summarySchema, type Summary } from "./schema";
import { usageOfResult, type CallOutcome, type CallUsage, type UsageRecorder } from "../usage/extract";

export const SUMMARY_MODEL = "claude-sonnet-5-5";

/**
 * `auth`: the subscription login failed; `limit`: a usage or rate limit (retrying is pointless, the batch stops);
 * `environment`: the failure is not this video's fault (Claude overloaded, 5xx, network, CLI crash). Auth, limit and
 * environment failures never spend an attempt at once: the first two never, the last under rule R (`pending-failures.ts`).
 */
export type SummariseOutcome =
  | { ok: true; summary: Summary; model: string; usage: unknown; costUsd: number | null; attempts: number }
  | { ok: false; reason: string; auth: boolean; limit: boolean; environment: boolean; attempts: number };
/** `onUsage` is called once per attempt (1 or 2) with that attempt's numbers; a fault in it never changes an outcome. */
export type Summariser = (message: string, opts?: { onUsage?: UsageRecorder }) => Promise<SummariseOutcome>;

const MAX_ATTEMPTS = 2;
// Defence in depth: a call that would be billed to an API key is aborted. A denylist, not "only none",
// so a CLI that labels the subscription token differently cannot block the unattended run.
const API_KEY_SOURCES = new Set(["ANTHROPIC_API_KEY", "apiKeyHelper", "/login managed key", "user", "project", "org", "temporary"]);

type Attempt =
  | { kind: "ok"; summary: Summary; model: string; usage: unknown; costUsd: number | null }
  | { kind: "retry"; reason: string; environment: boolean }
  | { kind: "auth"; reason: string }
  | { kind: "limit"; reason: string };

const AUTH_ERRORS = new Set(["authentication_failed", "oauth_org_not_allowed", "billing_error", "account_on_hold"]);
const STDERR_TAIL = 500;
const ITEM_TERMINAL_REASONS = new Set(["prompt_too_long", "structured_output_retry_exhausted"]);
// Result subtypes caused by the infrastructure; every other non-success subtype (max turns, retries exhausted) is the item's.
const ENVIRONMENT_SUBTYPES = new Set(["error_during_execution", "error_max_budget_usd"]);

/** The reason is printed: hide URL userinfo and keep it to one bounded line. */
function oneLine(text: string, max: number): string {
  return scrubUserinfo(text).replace(/\s+/g, " ").trim().slice(0, max);
}

/**
 * The bundled CLI validates `--json-schema` with a draft-07 validator and rejects the `$schema` URI that zod emits
 * (draft 2020-12), so the keyword is dropped; the structure is unchanged.
 */
export function cliJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(summarySchema) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}

/** The only module that talks to the Agent SDK; `query` is injected. */
export function createAgentSummariser(deps: { query: typeof query; prompt: { text: string; sha256: string }; model?: string }): Summariser {
  const configured = deps.model ?? SUMMARY_MODEL;
  const options = {
    systemPrompt: deps.prompt.text,
    tools: [],
    settingSources: [],
    strictMcpConfig: true,
    settings: { disableClaudeAiConnectors: true },
    persistSession: false,
    title: "ai-digest summarise",
    model: configured,
    maxTurns: 5,
    outputFormat: { type: "json_schema" as const, schema: cliJsonSchema() },
  };

  // Bounded tail of the CLI's stderr for the current attempt; the SDK only reports it through this callback.
  let stderrTail = "";
  const tailSuffix = () => {
    const tail = oneLine(stderrTail.slice(-STDERR_TAIL), STDERR_TAIL);
    return tail ? ` (stderr: ${tail})` : "";
  };

  const NO_USAGE: CallUsage = { measured: "none", model: null, input: null, output: null, cacheRead: null, cacheCreation: null, costUsd: null, numTurns: null, durationMs: null, isError: null, subtype: null };

  async function attempt(message: string, record: (u: CallUsage, outcome: CallOutcome) => void): Promise<Attempt> {
    let model = configured;
    let assistantError: string | undefined;
    stderrTail = "";
    const stderr = (data: string) => {
      stderrTail = (stderrTail + data).slice(-STDERR_TAIL * 2);
    };
    try {
      for await (const m of deps.query({ prompt: message, options: { ...options, stderr } })) {
        if (m.type === "system" && m.subtype === "init") {
          if (API_KEY_SOURCES.has(m.apiKeySource)) {
            record(NO_USAGE, "auth");
            return { kind: "auth", reason: `the call would use an API key (apiKeySource=${m.apiKeySource})` };
          }
          model = m.model;
        } else if (m.type === "assistant") {
          if (m.error) assistantError = m.error;
        } else if (m.type === "result") {
          const usage = usageOfResult(m);
          const status = "api_error_status" in m ? m.api_error_status : undefined;
          if (m.is_error || m.subtype !== "success") {
            const detail = "result" in m && typeof m.result === "string" ? oneLine(m.result, 300) : "";
            const errors = "errors" in m && Array.isArray(m.errors) ? oneLine(m.errors.join("; "), 300) : "";
            const terminal = m.terminal_reason;
            const reason = m.is_error
              ? `api error status=${status ?? "-"}${terminal ? ` ${terminal}` : ""}${detail ? `: ${detail}` : ""}${errors ? `: ${errors}` : ""}`
              : `result ${m.subtype}${terminal ? ` terminal=${terminal}` : ""}${errors ? `: ${errors}` : ""}`;
            if ((assistantError && AUTH_ERRORS.has(assistantError)) || (!assistantError && (status === 401 || status === 403))) {
              record(usage, "auth");
              return { kind: "auth", reason };
            }
            if (assistantError === "rate_limit" || (!assistantError && status === 429)) {
              record(usage, "limit");
              return { kind: "limit", reason };
            }
            // An error subtype decides first: the CLI sets `is_error` on those results too (no API status there).
            const environment =
              m.subtype !== "success"
                ? ENVIRONMENT_SUBTYPES.has(m.subtype)
                : !(terminal && ITEM_TERMINAL_REASONS.has(terminal)) && (status == null || status >= 500);
            record(usage, "error_result");
            return { kind: "retry", reason, environment };
          }
          const parsed = summarySchema.safeParse(m.structured_output);
          if (!parsed.success) {
            record(usage, "invalid");
            return { kind: "retry", reason: `invalid structured output: ${parsed.error.issues[0]?.message ?? "unknown"}`, environment: false };
          }
          record(usage, "ok");
          return { kind: "ok", summary: parsed.data, model, usage: m.modelUsage ?? null, costUsd: m.total_cost_usd ?? null };
        }
      }
      record(NO_USAGE, "no_result");
      return { kind: "retry", reason: `no result message${tailSuffix()}`, environment: true };
    } catch (err) {
      record(NO_USAGE, "thrown");
      const msg = oneLine(err instanceof Error ? err.message : String(err), 300);
      return { kind: "retry", reason: `query failed: ${msg}${tailSuffix()}`, environment: true };
    }
  }

  return async (message, opts) => {
    let reason = "";
    let environment = false;
    for (let attempts = 1; attempts <= MAX_ATTEMPTS; attempts += 1) {
      // A recorder fault (a store that cannot be written) must never change an outcome.
      const record = (u: CallUsage, outcome: CallOutcome) => {
        try {
          opts?.onUsage?.({ ...u, outcome, attempt: attempts });
        } catch {
          // ignored on purpose
        }
      };
      const r = await attempt(message, record);
      if (r.kind === "ok") return { ok: true, summary: r.summary, model: r.model, usage: r.usage, costUsd: r.costUsd, attempts };
      if (r.kind === "auth") return { ok: false, reason: r.reason, auth: true, limit: false, environment: false, attempts };
      if (r.kind === "limit") return { ok: false, reason: r.reason, auth: false, limit: true, environment: false, attempts };
      reason = r.reason;
      environment = r.environment; // the last attempt decides
    }
    return { ok: false, reason, auth: false, limit: false, environment, attempts: MAX_ATTEMPTS };
  };
}
