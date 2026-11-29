import type { query } from "@anthropic-ai/claude-agent-sdk";

const WORDS = [
  "To", "jest", "przykładowa", "odpowiedź", "testowa", "o", "tym", "materiale.", "Omawia", "narzędzia", "i",
  "workflow", "z", "transkryptu,", "bez", "żadnego", "wywołania", "Claude.", "Koniec", "odpowiedzi.",
];
const CHUNKS = WORDS.length; // 20
const SHARE_TASK = /\nZadanie: podsumowanie dla zespołu \((en|pl)\)\s*$/;
const SHARE_REPLIES = {
  en: [
    "Subject: E2E team note\n\n",
    "## Context\nA scripted note about this material.\n\n",
    "## Key insight\nThe tool does one thing well.\n\n",
    "## How it applies\nTry it on one small task.\n\n",
    "## Next step\nShare the result with the team.",
  ],
  pl: [
    "Subject: Notatka testowa E2E\n\n",
    "## Kontekst\nTestowa notatka o tym materiale.\n\n",
    "## Najważniejszy wniosek\nNarzędzie robi jedną rzecz dobrze.\n\n",
    "## Jak to zastosować\nSpróbuj na jednym małym zadaniu.\n\n",
    "## Następny krok\nPokaż wynik zespołowi.",
  ],
};
/** The reply split into word-sized chunks that keep their whitespace. */
const shareChunks = (lang: "en" | "pl") => SHARE_REPLIES[lang].join("").split(/(?<=\s)/);
const PREVIEW_SUMMARY = {
  tldr: "Testowy podgląd E2E: to jest przykładowe streszczenie bez wywołania Claude.",
  whats_new: ["Pierwsza testowa nowość", "Druga testowa nowość"],
  for_whom: "Dla testów przeglądarkowych",
  verdict: "watch",
  verdict_reason: "Wynik skryptowany przez atrapę E2E.",
  highlights: [{ t: "01:05", note: "Testowy fragment" }],
  tags: ["e2e"],
};
/** The fixed usage of every scripted result: 1000 in, 200 out, 0.01 USD (`[e2e:heavy]` reports 300 000 in). */
const usageFields = (input = 1000) => ({
  total_cost_usd: 0.01,
  modelUsage: { "e2e-fake": { inputTokens: input, outputTokens: 200, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.01 } },
});
/** The fixed plan reading of every scripted normal answer: 42 % of the 5 h window (resets in 1 h), 17 % of the 7 day window (3 days). */
const planEvent = (now: Date) => {
  const base = Math.floor(now.getTime() / 1000);
  return {
    type: "rate_limit_event",
    rate_limit_info: {
      status: "allowed",
      rateLimitType: "five_hour",
      resetsAt: base + 3600,
      unifiedWindows: {
        five_hour: { utilization: 0.42, resetsAt: base + 3600, status: "allowed" },
        seven_day: { utilization: 0.17, resetsAt: base + 3 * 86400, status: "allowed" },
      },
    },
  };
};
/** `[e2e:long]`: 40 short lines, so the live answer outgrows a small viewport while it streams (follow proof). */
const LONG_LINES = Array.from({ length: 40 }, (_, i) => `Linia ${i + 1} długiej odpowiedzi testowej.\n`);
const ABORT = () => Object.assign(new Error("aborted"), { name: "AbortError" });

function pause(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(ABORT());
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(ABORT());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * The E2E-only scripted `query`: SDK-shaped messages (init without an API key, the reply in 20 chunks `delayMs`
 * apart, a result) for the REAL chat adapter. `[e2e:limit]` / `[e2e:error]` / `[e2e:auth]` in the question select a
 * rejected rate-limit event / an error result / a 401 result; `[e2e:warning]` adds an allowed_warning event before a full answer. `[e2e:long]` streams 40 one-line chunks instead of 20 words. Every normal answer (chat, share, preview) first yields one `allowed` event with fixed plan windows (42 % of 5 h, 17 % of 7 days). `[e2e:heavy]` reports 300 000 input tokens (usage metering: above the default thread pool, below the default day pool). Every result carries `modelUsage` and `total_cost_usd`. A prompt ending in the share task line gets a share-shaped reply (subject plus four sections). Never reaches Claude; `chatQueryFor` hands it out only under its guards.
 */
export function createE2eQuery(deps: { delayMs?: number; now?: () => Date } = {}): typeof query {
  const delayMs = deps.delayMs ?? 150;
  const now = deps.now ?? (() => new Date());
  const fake = (params: { prompt: unknown; options?: { abortController?: AbortController; outputFormat?: unknown; systemPrompt?: unknown } }) =>
    (async function* () {
      const signal = params.options?.abortController?.signal;
      const prompt = typeof params.prompt === "string" ? params.prompt : "";
      // Only the question counts: earlier messages of the thread may quote a marker.
      const question = prompt.slice(prompt.lastIndexOf("Pytanie:"));
      yield { type: "system", subtype: "init", apiKeySource: "none", model: "e2e-fake" };
      // The settings preview: a structured-output call. The markers sit in the candidate prompt (the system prompt).
      const options = params.options as { outputFormat?: { type?: string }; systemPrompt?: unknown } | undefined;
      if (options?.outputFormat?.type === "json_schema") {
        const system = typeof options.systemPrompt === "string" ? options.systemPrompt : "";
        if (system.includes("[e2e:limit]")) {
          yield { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: Math.floor((now().getTime() + 3600_000) / 1000) } };
          return;
        }
        if (system.includes("[e2e:auth]")) {
          yield { type: "result", subtype: "success", is_error: true, api_error_status: 401, result: "e2e scripted auth failure" };
          return;
        }
        if (system.includes("[e2e:error]")) {
          yield { type: "result", subtype: "success", is_error: true, api_error_status: 500, result: "e2e scripted error" };
          return;
        }
        yield planEvent(now());
        await pause(delayMs * CHUNKS, signal);
        yield { type: "result", subtype: "success", is_error: false, result: "", structured_output: PREVIEW_SUMMARY, ...usageFields() };
        return;
      }
      const share = SHARE_TASK.exec(prompt);
      if (share) {
        yield planEvent(now());
        let reply = "";
        for (const chunk of shareChunks(share[1] as "en" | "pl")) {
          await pause(delayMs, signal);
          reply += chunk;
          yield { type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: chunk } } };
        }
        yield { type: "result", subtype: "success", is_error: false, result: reply, ...usageFields() };
        return;
      }
      if (question.includes("[e2e:limit]")) {
        yield { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: Math.floor((now().getTime() + 3600_000) / 1000) } };
        return;
      }
      if (question.includes("[e2e:auth]")) {
        yield { type: "result", subtype: "success", is_error: true, api_error_status: 401, result: "e2e scripted auth failure" };
        return;
      }
      if (question.includes("[e2e:error]")) {
        yield { type: "result", subtype: "success", is_error: true, api_error_status: 500, result: "e2e scripted error" };
        return;
      }
      yield planEvent(now());
      // A warning is not a stop: the event comes first and the answer follows in full.
      if (question.includes("[e2e:warning]")) {
        yield { type: "rate_limit_event", rate_limit_info: { status: "allowed_warning", rateLimitType: "five_hour", resetsAt: Math.floor((now().getTime() + 3600_000) / 1000) } };
      }
      // `[e2e:heavy]` (above the default thread pool, below the default day pool) reports 300 000 input tokens.
      const input = question.includes("[e2e:heavy]") ? 300_000 : 1000;
      yield { type: "stream_event", event: { type: "message_start", message: { usage: { input_tokens: input, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } } };
      let text = "";
      const chunks = question.includes("[e2e:long]") ? LONG_LINES : WORDS.map((w, i) => `${w}${i < CHUNKS - 1 ? " " : ""}`);
      for (const chunk of chunks) {
        await pause(delayMs, signal);
        text += chunk;
        yield { type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: chunk } } };
      }
      yield { type: "stream_event", event: { type: "message_delta", usage: { output_tokens: 200 } } };
      yield { type: "result", subtype: "success", is_error: false, result: text, ...usageFields(input) };
    })();
  return fake as unknown as typeof query;
}
