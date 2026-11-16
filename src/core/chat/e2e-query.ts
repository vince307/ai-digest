import type { query } from "@anthropic-ai/claude-agent-sdk";

const WORDS = [
  "To", "jest", "przykładowa", "odpowiedź", "testowa", "o", "tym", "materiale.", "Omawia", "narzędzia", "i",
  "workflow", "z", "transkryptu,", "bez", "żadnego", "wywołania", "Claude.", "Koniec", "odpowiedzi.",
];
const CHUNKS = WORDS.length; // 20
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
 * apart, a result) for the REAL chat adapter. `[e2e:limit]` / `[e2e:error]` in the question select a rejected
 * rate-limit event / an error result. Never reaches Claude; `chatQueryFor` hands it out only under its guards.
 */
export function createE2eQuery(deps: { delayMs?: number; now?: () => Date } = {}): typeof query {
  const delayMs = deps.delayMs ?? 150;
  const now = deps.now ?? (() => new Date());
  const fake = (params: { prompt: unknown; options?: { abortController?: AbortController } }) =>
    (async function* () {
      const signal = params.options?.abortController?.signal;
      const prompt = typeof params.prompt === "string" ? params.prompt : "";
      // Only the question counts: earlier messages of the thread may quote a marker.
      const question = prompt.slice(prompt.lastIndexOf("Pytanie:"));
      yield { type: "system", subtype: "init", apiKeySource: "none", model: "e2e-fake" };
      if (question.includes("[e2e:limit]")) {
        yield { type: "rate_limit_event", rate_limit_info: { status: "rejected", resetsAt: Math.floor((now().getTime() + 3600_000) / 1000) } };
        return;
      }
      if (question.includes("[e2e:error]")) {
        yield { type: "result", subtype: "success", is_error: true, api_error_status: 500, result: "e2e scripted error" };
        return;
      }
      let text = "";
      for (let i = 0; i < CHUNKS; i += 1) {
        await pause(delayMs, signal);
        const chunk = `${WORDS[i]}${i < CHUNKS - 1 ? " " : ""}`;
        text += chunk;
        yield { type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: chunk } } };
      }
      yield { type: "result", subtype: "success", is_error: false, result: text };
    })();
  return fake as unknown as typeof query;
}
