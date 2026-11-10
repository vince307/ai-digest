import type { query } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { scrubUserinfo } from "../transcripts/types";
import { summarySchema, type Summary } from "./schema";

export const SUMMARY_MODEL = "claude-sonnet-5-5";

export type SummariseOutcome =
  | { ok: true; summary: Summary; model: string; usage: unknown; costUsd: number | null; attempts: number }
  | { ok: false; reason: string; auth: boolean; attempts: number };
export type Summariser = (message: string) => Promise<SummariseOutcome>;

const MAX_ATTEMPTS = 2;
// Defence in depth: a call that would be billed to an API key is aborted. A denylist, not "only none",
// so a CLI that labels the subscription token differently cannot block the unattended run.
const API_KEY_SOURCES = new Set(["ANTHROPIC_API_KEY", "apiKeyHelper", "/login managed key", "user", "project", "org", "temporary"]);

type Attempt =
  | { kind: "ok"; summary: Summary; model: string; usage: unknown; costUsd: number | null }
  | { kind: "retry"; reason: string }
  | { kind: "auth"; reason: string };

/**
 * The bundled CLI validates `--json-schema` with a draft-07 validator and rejects the `$schema` URI that zod emits
 * (draft 2020-12), so the keyword is dropped; the structure is unchanged.
 */
function cliJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(summarySchema) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}

/** The only module that talks to the Agent SDK; `query` is injected. */
export function createAgentSummariser(deps: { query: typeof query; prompt: { text: string; sha256: string } }): Summariser {
  const options = {
    systemPrompt: deps.prompt.text,
    tools: [],
    settingSources: [],
    strictMcpConfig: true,
    settings: { disableClaudeAiConnectors: true },
    persistSession: false,
    title: "ai-digest summarise",
    model: SUMMARY_MODEL,
    maxTurns: 5,
    outputFormat: { type: "json_schema" as const, schema: cliJsonSchema() },
  };

  async function attempt(message: string): Promise<Attempt> {
    let model = SUMMARY_MODEL;
    try {
      for await (const m of deps.query({ prompt: message, options })) {
        if (m.type === "system" && m.subtype === "init") {
          if (API_KEY_SOURCES.has(m.apiKeySource)) {
            return { kind: "auth", reason: `the call would use an API key (apiKeySource=${m.apiKeySource})` };
          }
          model = m.model;
        } else if (m.type === "result") {
          if (m.subtype !== "success") return { kind: "retry", reason: `result ${m.subtype}` };
          const parsed = summarySchema.safeParse(m.structured_output);
          if (!parsed.success) return { kind: "retry", reason: `invalid structured output: ${parsed.error.issues[0]?.message ?? "unknown"}` };
          return { kind: "ok", summary: parsed.data, model, usage: m.modelUsage ?? null, costUsd: m.total_cost_usd ?? null };
        }
      }
      return { kind: "retry", reason: "no result message" };
    } catch (err) {
      // The reason is printed: hide URL userinfo and keep it to one bounded line.
      const msg = scrubUserinfo(err instanceof Error ? err.message : String(err)).replace(/\s+/g, " ").slice(0, 300);
      return { kind: "retry", reason: `query failed: ${msg}` };
    }
  }

  return async (message) => {
    let reason = "";
    for (let attempts = 1; attempts <= MAX_ATTEMPTS; attempts += 1) {
      const r = await attempt(message);
      if (r.kind === "ok") return { ok: true, summary: r.summary, model: r.model, usage: r.usage, costUsd: r.costUsd, attempts };
      if (r.kind === "auth") return { ok: false, reason: r.reason, auth: true, attempts };
      reason = r.reason;
    }
    return { ok: false, reason, auth: false, attempts: MAX_ATTEMPTS };
  };
}
