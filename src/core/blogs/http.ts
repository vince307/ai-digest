import { causeChain } from "../fatal";

export type StatusClass = "ok" | "transient" | "permanent";

/** Names the project to the blog hosts; carries no secret. */
export const USER_AGENT = "ai-digest/1.0 (personal weekly digest reader)";

/** 2xx ok; 403, 408, 429 and 5xx may pass on their own (transient); everything else is a permanent refusal. */
export function classifyFeedStatus(status: number): StatusClass {
  if (status >= 200 && status < 300) return "ok";
  if (status === 403 || status === 408 || status === 429 || status >= 500) return "transient";
  return "permanent";
}

export class BodyTooLargeError extends Error {
  constructor(readonly maxBytes: number) {
    super(`body larger than ${maxBytes} bytes`);
    this.name = "BodyTooLargeError";
  }
}

/** Name, code and syscall only: never a message, which may carry the URL. */
export function transportTags(err: unknown): string {
  const levels = causeChain(err);
  // Level 0 keeps its own code/syscall: a raw `node:http` error (the guarded path) carries them there, undici's does not.
  return [levels[0]?.name ?? "error", ...levels.flatMap((l) => [l.code, l.syscall])].filter(Boolean).join(" ");
}

/**
 * Reads a response body up to `maxBytes`. On excess: `truncate` returns the head, `throw` raises
 * `BodyTooLargeError`. The stream is cancelled either way. A read failure throws a body-free message.
 */
export async function readBody(res: Response, maxBytes: number, onExceed: "truncate" | "throw"): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let exceeded = false;
  try {
    while (size <= maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.byteLength;
    }
    exceeded = size > maxBytes;
  } catch {
    throw new Error("request failed (body read)");
  } finally {
    await reader.cancel().catch(() => {});
  }
  if (exceeded && onExceed === "throw") throw new BodyTooLargeError(maxBytes);
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all.subarray(0, maxBytes));
}

export interface BoundedGet {
  status: number;
  /** Empty for a non-2xx answer (the body is never read). */
  body: string;
}

/** One GET with a timeout, redirects followed, the project User-Agent and a body cap that throws. */
export async function getBounded(
  fetchImpl: typeof fetch,
  url: string,
  opts: { timeoutMs: number; maxBytes: number },
): Promise<BoundedGet> {
  let res: Response;
  try {
    res = await fetchImpl(url, {
      redirect: "follow",
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(opts.timeoutMs),
    });
  } catch (err) {
    throw new Error(`request failed (${transportTags(err)})`);
  }
  if (classifyFeedStatus(res.status) !== "ok") {
    await res.body?.cancel().catch(() => {});
    return { status: res.status, body: "" };
  }
  return { status: res.status, body: await readBody(res, opts.maxBytes, "throw") };
}
