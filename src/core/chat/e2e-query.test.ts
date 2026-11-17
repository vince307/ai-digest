import { describe, expect, it } from "vitest";
import { createPreviewAgent } from "../settings/preview-agent";
import { summarySchema } from "../summarise/schema";
import { childEnv } from "./agent";
import { createE2eQuery } from "./e2e-query";

const NOW = new Date("2026-11-17T10:00:00.000Z");
const run = (systemPrompt: string, signal = new AbortController().signal) =>
  createPreviewAgent({ query: createE2eQuery({ delayMs: 1, now: () => NOW }), claudeExecutable: null, env: childEnv({ CLAUDE_CODE_OAUTH_TOKEN: "t" }), now: () => NOW })({
    systemPrompt,
    message: "MSG",
    model: "claude-opus-5-5",
    signal,
  });

describe("createE2eQuery structured-output branch (the settings preview)", () => {
  it("answers a schema-valid Polish summary through the real preview adapter", async () => {
    const out = await run("kandydat");
    expect(out.kind).toBe("complete");
    if (out.kind !== "complete") return;
    expect(summarySchema.safeParse(out.summary).success).toBe(true);
    expect(out.summary.verdict).toBe("watch");
    expect(out.summary.tldr).toContain("Testowy podgląd E2E");
  });

  it.each([
    ["[e2e:limit]", "limit"],
    ["[e2e:error]", "error"],
    ["[e2e:auth]", "auth"],
  ])("%s in the system prompt scripts a %s outcome", async (marker, kind) => {
    expect((await run(`prompt ${marker}`)).kind).toBe(kind);
  });

  it("an abort ends the scripted reply as stopped", async () => {
    const c = new AbortController();
    const p = run("kandydat", c.signal);
    c.abort();
    expect((await p).kind).toBe("stopped");
  });
});
