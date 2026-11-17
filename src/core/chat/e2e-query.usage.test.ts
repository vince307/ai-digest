import { describe, expect, it } from "vitest";
import { createE2eQuery } from "./e2e-query";

async function all(prompt: string, options: Record<string, unknown> = {}) {
  const out: Record<string, unknown>[] = [];
  for await (const m of createE2eQuery({ delayMs: 0 })({ prompt, options } as never)) out.push(m as Record<string, unknown>);
  return out;
}
const result = (ms: Record<string, unknown>[]) => ms.find((m) => m.type === "result") as Record<string, unknown>;

describe("E2E fake usage", () => {
  it("every result carries the fixed modelUsage and cost, for chat, share and preview", async () => {
    const chat = result(await all("Pytanie: czemu?"));
    const share = result(await all("x\nZadanie: podsumowanie dla zespołu (pl)"));
    const preview = result(await all("m", { outputFormat: { type: "json_schema" }, systemPrompt: "kandydat" }));
    for (const r of [chat, share, preview]) {
      expect(r.total_cost_usd).toBe(0.01);
      expect(r.modelUsage).toEqual({ "e2e-fake": { inputTokens: 1000, outputTokens: 200, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.01 } });
    }
  });

  it("the chat path yields message_start and message_delta usage events", async () => {
    const types = (await all("Pytanie: czemu?")).filter((m) => m.type === "stream_event").map((m) => (m.event as { type: string }).type);
    expect(types).toContain("message_start");
    expect(types).toContain("message_delta");
  });

  it("[e2e:heavy] reports 300 000 input tokens", async () => {
    const r = result(await all("Pytanie: [e2e:heavy] czemu?"));
    expect((r.modelUsage as Record<string, { inputTokens: number }>)["e2e-fake"].inputTokens).toBe(300_000);
  });
});
