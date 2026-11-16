import type { query } from "@anthropic-ai/claude-agent-sdk";
import { scrubUserinfo } from "../transcripts/types";
import { SUMMARY_MODEL } from "../summarise/agent";

/** One pinned model for the engine and the chat. */
export const CHAT_MODEL = SUMMARY_MODEL;

export type ChildEnv = Record<string, string>;
export const LIMIT_TYPES = ["five_hour", "seven_day", "seven_day_opus", "seven_day_sonnet", "seven_day_overage_included", "overage", "other"] as const;
export type LimitType = (typeof LIMIT_TYPES)[number];
const toLimitType = (v: unknown): LimitType => (LIMIT_TYPES as readonly unknown[]).includes(v) ? (v as LimitType) : "other";

/** The optional journal words of an outcome: closed-set values and an ISO instant, never free text. */
export function limitWords(outcome: Pick<ChatOutcome, "kind" | "limitType" | "limitWarning">, until?: Date): string {
  if (outcome.kind === "limit") return ` limit_type=${outcome.limitType ?? "other"}${until ? ` until=${until.toISOString()}` : ""}`;
  if (outcome.limitWarning) return ` limit_status=allowed_warning limit_type=${outcome.limitWarning}`;
  return "";
}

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
}
export interface ChatAgentInput {
  systemPrompt: string;
  prompt: string;
  signal: AbortSignal;
  onDelta(text: string): void;
}
export type ChatAgent = (input: ChatAgentInput) => Promise<ChatOutcome>;

// The only names the Claude child may see: `Options.env` replaces the child's environment, so SMTP_PASS and the other
// portal secrets never reach it.
const CHILD_ENV_NAMES = [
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
const API_KEY_SOURCES = new Set(["ANTHROPIC_API_KEY", "apiKeyHelper", "/login managed key", "user", "project", "org", "temporary"]);
const AUTH_ERRORS = new Set(["authentication_failed", "oauth_org_not_allowed", "billing_error", "account_on_hold"]);
const FALLBACK_RESET_MS = 5 * 3600_000;
const MAX_RESET_MS = 8 * 86_400_000;
const REASON_MAX = 300;

const oneLine = (text: string, max = REASON_MAX): string => scrubUserinfo(text).replace(/\s+/g, " ").trim().slice(0, max);

/** A number below 1e12 is epoch seconds, otherwise milliseconds; unusable values fall back to now + 5 h. */
function parseResetsAt(value: unknown, now: Date): Date {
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

  return async (input) => {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (input.signal.aborted) controller.abort();
    else input.signal.addEventListener("abort", abort, { once: true });

    let text = "";
    let assistantError: string | undefined;
    const stopped = (): ChatOutcome => ({ kind: "stopped", text, reason: "aborted" });
    let limitWarning: LimitType | undefined;
    let seenType: LimitType | undefined;
    const limit = (reason: string, resetsAt: unknown): ChatOutcome => ({
      kind: "limit",
      text,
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
        ...(deps.claudeExecutable ? { pathToClaudeCodeExecutable: deps.claudeExecutable } : {}),
      };
      for await (const m of deps.query({ prompt: input.prompt, options })) {
        if (controller.signal.aborted) return stopped();
        if (m.type === "system" && m.subtype === "init") {
          if (API_KEY_SOURCES.has(m.apiKeySource)) {
            return { kind: "auth", text, reason: `the call would use an API key (apiKeySource=${m.apiKeySource})` };
          }
        } else if (m.type === "stream_event") {
          const e = m.event;
          if (e.type === "content_block_delta" && e.delta.type === "text_delta" && e.delta.text) {
            text += e.delta.text;
            input.onDelta(e.delta.text);
          }
        } else if (m.type === "rate_limit_event") {
          const info = m.rate_limit_info;
          seenType = toLimitType(info.rateLimitType);
          // Only a rejected limit ends the turn; a warning is remembered and the call goes on (owner decision 2026-11-16).
          if (info.status === "rejected") return limit("rate limit rejected", info.resetsAt);
          if (info.status === "allowed_warning") limitWarning = seenType;
        } else if (m.type === "assistant") {
          if (m.error) assistantError = m.error;
        } else if (m.type === "result") {
          const status = "api_error_status" in m ? m.api_error_status : undefined;
          if (m.is_error || m.subtype !== "success") {
            const detail = "result" in m && typeof m.result === "string" ? oneLine(m.result) : "";
            const reason = `api error status=${status ?? "-"}${detail ? `: ${detail}` : ""}`;
            if ((assistantError && AUTH_ERRORS.has(assistantError)) || (!assistantError && (status === 401 || status === 403))) {
              return { kind: "auth", text, reason };
            }
            if (assistantError === "rate_limit" || (!assistantError && status === 429)) return limit(reason, undefined);
            return { kind: "error", text, reason };
          }
          if (!text && typeof m.result === "string") text = m.result;
          return { kind: "complete", text, reason: "", ...(limitWarning ? { limitWarning } : {}) };
        }
      }
      if (controller.signal.aborted) return stopped();
      if (assistantError === "rate_limit") return limit("rate limit", undefined);
      return { kind: "error", text, reason: "no result message" };
    } catch (err) {
      if (controller.signal.aborted) return stopped();
      return { kind: "error", text, reason: `query failed: ${oneLine(err instanceof Error ? err.message : String(err))}` };
    } finally {
      input.signal.removeEventListener("abort", abort);
      // An early return (limit, auth) leaves the child running until the generator is closed: abort it.
      controller.abort();
    }
  };
}
