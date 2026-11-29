import type { query } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { describeError } from "../fatal";
import { scrubUserinfo } from "../transcripts/types";
import { summarySchema, type Summary } from "./schema";
import { parsePlanEvent, type PlanRecorder } from "../usage/plan";
import { usageOfResult, type CallOutcome, type CallUsage, type UsageRecorder } from "../usage/extract";

export const SUMMARY_MODEL = "claude-sonnet-5-5";

/**
 * `auth`: the subscription login failed; `limit`: a usage or rate limit (retrying is pointless, the batch stops);
 * `environment`: the failure is not this video's fault (Claude overloaded, 5xx, network, CLI crash). Auth, limit and
 * environment failures never spend an attempt at once: the first two never, the last under rule R (`pending-failures.ts`).
 */
export type SummariseOutcome =
  | { ok: true; summary: Summary; model: string; usage: unknown; costUsd: number | null; attempts: number }
  | { ok: false; reason: string; auth: boolean; limit: boolean; environment: boolean; attempts: number; error?: string };
/** `onUsage` is called once per attempt (1 or 2) with that attempt's numbers; a fault in it never changes an outcome. */
/** `onPlan` gets the plan windows of every `rate_limit_event` the call saw; a fault in it never changes an outcome. */
export type Summariser = (message: string, opts?: { onUsage?: UsageRecorder; onPlan?: PlanRecorder }) => Promise<SummariseOutcome>;

const MAX_ATTEMPTS = 2;
// Defence in depth: a call that would be billed to an API key is aborted. A denylist, not "only none",
// so a CLI that labels the subscription token differently cannot block the unattended run.
const API_KEY_SOURCES = new Set(["ANTHROPIC_API_KEY", "apiKeyHelper", "/login managed key", "user", "project", "org", "temporary"]);

type Attempt =
  | { kind: "ok"; summary: Summary; model: string; usage: unknown; costUsd: number | null }
  | { kind: "retry"; reason: string; environment: boolean }
  | { kind: "auth"; reason: string; error: string }
  | { kind: "limit"; reason: string };

// Account-wide words: the batch stops and nothing is spent. Every other SDK word is environment (held by rule R)
// except `max_output_tokens`, which is the item's own fault.
const AUTH_ERRORS = new Set([
  "authentication_failed",
  "oauth_org_not_allowed",
  "billing_error",
  "account_on_hold",
  "verification_required",
  "cloud_credential_error",
]);
const ITEM_ERRORS = new Set(["max_output_tokens"]);
// The only words that may reach the journal as ` error=<word>`.
const KNOWN_WORDS = new Set([...AUTH_ERRORS, ...ITEM_ERRORS, "rate_limit", "overloaded", "invalid_request", "model_not_found", "server_error", "unknown"]);
const ITEM_SUBTYPES = new Set(["error_max_turns", "error_max_structured_output_retries"]);
const STDERR_TAIL = 500;
const ITEM_TERMINAL_REASONS = new Set(["prompt_too_long", "structured_output_retry_exhausted"]);

/** The reason is printed: hide URL userinfo, drop quotes and control characters, keep it to one bounded line. */
function oneLine(text: string, max: number): string {
  return scrubUserinfo(text).replace(/["\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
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

  async function attempt(message: string, record: (u: CallUsage, outcome: CallOutcome) => void, onPlan?: PlanRecorder): Promise<Attempt> {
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
            return { kind: "auth", reason: `the call would use an API key (apiKeySource=${m.apiKeySource})`, error: "api_key" };
          }
          model = m.model;
        } else if (m.type === "rate_limit_event") {
          try {
            const { readings, unparsed } = parsePlanEvent(m.rate_limit_info);
            if (readings.length > 0 || unparsed > 0) onPlan?.(readings, { unparsed });
          } catch {
            // a recorder fault never changes an outcome
          }
        } else if (m.type === "assistant") {
          if (m.error) assistantError = m.error;
        } else if (m.type === "result") {
          const usage = usageOfResult(m);
          const status = "api_error_status" in m ? m.api_error_status : undefined;
          if (m.is_error || m.subtype !== "success") {
            const detail = "result" in m && typeof m.result === "string" ? oneLine(m.result, 300) : "";
            const errors = "errors" in m && Array.isArray(m.errors) ? oneLine(m.errors.join("; "), 300) : "";
            const terminal = m.terminal_reason;
            const word = assistantError && KNOWN_WORDS.has(assistantError) ? assistantError : undefined;
            const reason =
              (m.is_error
                ? `api error status=${status ?? "-"}${terminal ? ` ${terminal}` : ""}${detail ? `: ${detail}` : ""}${errors ? `: ${errors}` : ""}`
                : `result ${m.subtype}${terminal ? ` terminal=${terminal}` : ""}${errors ? `: ${errors}` : ""}`) +
              (word ? ` error=${word}` : "") +
              tailSuffix();
            // Precedence, first match wins: auth, limit, positive item evidence, everything else environment.
            if (assistantError ? AUTH_ERRORS.has(assistantError) : status === 401 || status === 403) {
              record(usage, "auth");
              return { kind: "auth", reason, error: word ?? `status_${status}` };
            }
            if (assistantError === "rate_limit" || (!assistantError && status === 429)) {
              record(usage, "limit");
              return { kind: "limit", reason };
            }
            const item =
              ITEM_ERRORS.has(assistantError ?? "") ||
              (terminal != null && ITEM_TERMINAL_REASONS.has(terminal)) ||
              ITEM_SUBTYPES.has(m.subtype);
            record(usage, "error_result");
            return { kind: "retry", reason, environment: !item };
          }
          const parsed = summarySchema.safeParse(m.structured_output);
          if (!parsed.success) {
            const issue = parsed.error.issues[0];
            record(usage, "invalid");
            // zod quotes enum options in its message: it goes through `oneLine` like every other printed text.
            const where = oneLine(issue?.path.join(".") || "<root>", 100);
            return { kind: "retry", reason: `invalid structured output at ${where}: ${oneLine(issue?.message ?? "unknown", 300)} issues=${parsed.error.issues.length}`, environment: false };
          }
          record(usage, "ok");
          return { kind: "ok", summary: parsed.data, model, usage: m.modelUsage ?? null, costUsd: m.total_cost_usd ?? null };
        }
      }
      record(NO_USAGE, "no_result");
      return { kind: "retry", reason: `no result message${tailSuffix()}`, environment: true };
    } catch (err) {
      record(NO_USAGE, "thrown");
      const msg = oneLine(describeError(err), 300);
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
      const r = await attempt(message, record, opts?.onPlan);
      if (r.kind === "ok") return { ok: true, summary: r.summary, model: r.model, usage: r.usage, costUsd: r.costUsd, attempts };
      if (r.kind === "auth") return { ok: false, reason: r.reason, auth: true, limit: false, environment: false, attempts, error: r.error };
      if (r.kind === "limit") return { ok: false, reason: r.reason, auth: false, limit: true, environment: false, attempts };
      reason = r.reason;
      environment = r.environment; // the last attempt decides
    }
    return { ok: false, reason, auth: false, limit: false, environment, attempts: MAX_ATTEMPTS };
  };
}
