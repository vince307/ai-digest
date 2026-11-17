export type Measured = "full" | "partial" | "none";
export type CallOutcome = "ok" | "error_result" | "auth" | "limit" | "invalid" | "no_result" | "aborted" | "thrown";

/** The numbers of one Claude call; a count is null when unknown, never 0 by default. */
export interface CallUsage {
  measured: Measured;
  model: string | null;
  input: number | null;
  output: number | null;
  cacheRead: number | null;
  cacheCreation: number | null;
  costUsd: number | null;
  numTurns: number | null;
  durationMs: number | null;
  isError: boolean | null;
  subtype: string | null;
}

export type UsageRecorder = (u: CallUsage & { outcome: CallOutcome; attempt?: number }) => void;

export interface ResultLike {
  subtype?: string;
  is_error?: boolean;
  num_turns?: number;
  duration_ms?: number;
  total_cost_usd?: number;
  usage?: Record<string, unknown>;
  modelUsage?: Record<string, Record<string, unknown>>;
}

export interface StreamSample {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

const NONE: Omit<CallUsage, "isError" | "subtype" | "numTurns" | "durationMs"> = {
  measured: "none",
  model: null,
  input: null,
  output: null,
  cacheRead: null,
  cacheCreation: null,
  costUsd: null,
};

/** The numbers of an SDK `result` message: `modelUsage` summed over models, else `usage`, else `none` (never a 0). */
export function usageOfResult(m: ResultLike): CallUsage {
  const base = { numTurns: num(m.num_turns), durationMs: num(m.duration_ms), isError: typeof m.is_error === "boolean" ? m.is_error : null, subtype: typeof m.subtype === "string" ? m.subtype : null };
  // Total by construction (impl-review F1): the adapters call this before classifying a result, so a malformed field
  // must read as unknown and never throw into the outcome.
  const mu = m.modelUsage !== null && typeof m.modelUsage === "object" ? m.modelUsage : {};
  const keys = Object.keys(mu).filter((k) => mu[k] !== null && typeof mu[k] === "object");
  let input: number | null = null;
  let output: number | null = null;
  let cacheRead: number | null = null;
  let cacheCreation: number | null = null;
  let model: string | null = null;
  let cost = num(m.total_cost_usd);
  const add = (a: number | null, b: unknown): number | null => (num(b) === null ? a : (a ?? 0) + (b as number));
  if (keys.length > 0) {
    model = keys[0];
    cost = null;
    for (const k of keys) {
      const u = mu[k];
      input = add(input, u.inputTokens);
      output = add(output, u.outputTokens);
      cacheRead = add(cacheRead, u.cacheReadInputTokens);
      cacheCreation = add(cacheCreation, u.cacheCreationInputTokens);
      cost = add(cost, u.costUSD);
    }
    if (cost === null) cost = num(m.total_cost_usd);
  } else if (m.usage !== null && typeof m.usage === "object") {
    input = num(m.usage.input_tokens);
    output = num(m.usage.output_tokens);
    cacheRead = num(m.usage.cache_read_input_tokens);
    cacheCreation = num(m.usage.cache_creation_input_tokens);
  }
  const known = [input, output, cacheRead, cacheCreation].filter((v): v is number => v !== null);
  if (known.length === 0) return { ...NONE, ...base };
  // A crash or startup-error result carries zeroed values (sdk.d.ts): not a measured 0.
  if (m.is_error === true && known.every((v) => v === 0)) return { ...NONE, ...base };
  return { measured: "full", model, input, output, cacheRead, cacheCreation, costUsd: cost, ...base };
}

/** Accumulates one message's usage: `message_start` sets it, each `message_delta` overlays its non-null fields. */
export function accumulateStream(sample: StreamSample | null, event: unknown): StreamSample {
  const out: StreamSample = { ...(sample ?? {}) };
  const e = event as { type?: string; message?: { usage?: StreamSample }; usage?: StreamSample } | null;
  const src = e?.type === "message_start" ? e.message?.usage : e?.type === "message_delta" ? e.usage : undefined;
  if (!src) return out;
  for (const k of ["input_tokens", "output_tokens", "cache_read_input_tokens", "cache_creation_input_tokens"] as const) {
    const v = num(src[k]);
    if (v !== null) out[k] = v;
  }
  return out;
}

/** A turn that ended before a `result`: the stream sample's counts, no cost. */
export function usageOfStream(sample: StreamSample): CallUsage {
  return {
    measured: "partial",
    model: null,
    input: num(sample.input_tokens),
    output: num(sample.output_tokens),
    cacheRead: num(sample.cache_read_input_tokens),
    cacheCreation: num(sample.cache_creation_input_tokens),
    costUsd: null,
    numTurns: null,
    durationMs: null,
    isError: null,
    subtype: null,
  };
}

/** Input + output + cache read + cache creation over known values. */
export function poolTokens(u: Pick<CallUsage, "input" | "output" | "cacheRead" | "cacheCreation">): number {
  return (u.input ?? 0) + (u.output ?? 0) + (u.cacheRead ?? 0) + (u.cacheCreation ?? 0);
}
