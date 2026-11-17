import { describe, expect, it } from "vitest";
import { accumulateStream, poolTokens, usageOfResult, usageOfStream } from "./extract";

const mu = (i: number, o: number, cr: number, cc: number, cost: number) => ({
  inputTokens: i,
  outputTokens: o,
  cacheReadInputTokens: cr,
  cacheCreationInputTokens: cc,
  costUSD: cost,
});

describe("usageOfResult", () => {
  it("sums modelUsage over models and keeps the first key as the model", () => {
    const u = usageOfResult({
      subtype: "success",
      is_error: false,
      num_turns: 2,
      duration_ms: 900,
      total_cost_usd: 0.5,
      usage: { input_tokens: 1, output_tokens: 1 },
      modelUsage: { "model-a": mu(10, 20, 30, 40, 0.3), "model-b": mu(1, 2, 3, 4, 0.2) },
    });
    expect(u).toMatchObject({ measured: "full", model: "model-a", input: 11, output: 22, cacheRead: 33, cacheCreation: 44, numTurns: 2, durationMs: 900, isError: false, subtype: "success" });
    expect(u.costUsd).toBeCloseTo(0.5);
  });

  it("falls back to usage when modelUsage is absent", () => {
    const u = usageOfResult({ is_error: false, total_cost_usd: 0.01, usage: { input_tokens: 5, output_tokens: 6, cache_read_input_tokens: 7, cache_creation_input_tokens: 8 } });
    expect(u).toMatchObject({ measured: "full", input: 5, output: 6, cacheRead: 7, cacheCreation: 8, costUsd: 0.01 });
  });

  it("falls back to usage when modelUsage is an empty object", () => {
    const u = usageOfResult({ is_error: false, usage: { input_tokens: 5, output_tokens: 6 }, modelUsage: {} });
    expect(u).toMatchObject({ measured: "full", input: 5, output: 6 });
  });

  it("a result with neither field is none with null counts, never 0", () => {
    const u = usageOfResult({ is_error: false, subtype: "success" });
    expect(u).toMatchObject({ measured: "none", input: null, output: null, cacheRead: null, cacheCreation: null, costUsd: null });
  });

  it("a zeroed error result (both fields present, all 0) is none with null cost", () => {
    const u = usageOfResult({
      subtype: "error_during_execution",
      is_error: true,
      total_cost_usd: 0,
      usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      modelUsage: {},
    });
    expect(u).toMatchObject({ measured: "none", input: null, output: null, costUsd: null, isError: true, subtype: "error_during_execution" });
  });
});

describe("usageOfStream", () => {
  it("is partial with a null cost and keeps message_start's input when the delta's input is null", () => {
    let s = accumulateStream(null, {
      type: "message_start",
      message: { usage: { input_tokens: 100, output_tokens: 1, cache_read_input_tokens: 50, cache_creation_input_tokens: 0 } },
    });
    s = accumulateStream(s, { type: "message_delta", usage: { input_tokens: null, output_tokens: 42, cache_read_input_tokens: null, cache_creation_input_tokens: null } });
    const u = usageOfStream(s);
    expect(u).toMatchObject({ measured: "partial", input: 100, output: 42, cacheRead: 50, cacheCreation: 0, costUsd: null });
  });

  it("a delta overlays only its non-null fields", () => {
    let s = accumulateStream(null, { type: "message_start", message: { usage: { input_tokens: 10, output_tokens: 1 } } });
    s = accumulateStream(s, { type: "message_delta", usage: { input_tokens: 12, output_tokens: 5 } });
    expect(usageOfStream(s)).toMatchObject({ input: 12, output: 5 });
  });
});

describe("poolTokens", () => {
  it("adds the four counts over known values", () => {
    expect(poolTokens({ input: 1, output: 2, cacheRead: null, cacheCreation: 4 })).toBe(7);
    expect(poolTokens({ input: null, output: null, cacheRead: null, cacheCreation: null })).toBe(0);
  });
});

describe("usageOfResult never throws (impl-review F1)", () => {
  it("skips a malformed modelUsage entry and keeps the others, so a success stays a success", () => {
    const m = {
      subtype: "success",
      is_error: false,
      total_cost_usd: 0.5,
      modelUsage: { broken: null, "claude-x": { inputTokens: 10, outputTokens: 2, costUSD: 0.5 } },
    } as unknown as Parameters<typeof usageOfResult>[0];
    expect(() => usageOfResult(m)).not.toThrow();
    expect(usageOfResult(m)).toMatchObject({ measured: "full", input: 10, output: 2 });
  });

  it("a non-object usage reads none", () => {
    const m = { subtype: "success", usage: "x" } as unknown as Parameters<typeof usageOfResult>[0];
    expect(usageOfResult(m)).toMatchObject({ measured: "none", input: null });
  });
});
