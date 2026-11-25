import { connection } from "next/server";
import { acceptClientError, refuseClientError } from "../../../core/portal/client-error";
import { callerFromCookieHeader } from "../../../core/portal/caller";

const MAX_BYTES = 1024;
const HEADERS = { "cache-control": "no-store" };

function answer(status: number): Response {
  return new Response(null, { status, headers: HEADERS });
}

// The body up to MAX_BYTES, or null past it. Counted while streaming, so a chunked or lying body from a public caller
// is cancelled at the cap instead of buffered whole (the pattern of the share route's `readBoundedBody`).
async function readBoundedBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

// The client error channel (OB-210). POST only. Every line, refusals included, is classed by the presence of a session
// cookie (`callerFromCookieHeader`): no store is opened. The body is validated against fixed words and never echoed.
export async function POST(request: Request): Promise<Response> {
  await connection();
  const caller = callerFromCookieHeader(request.headers.get("cookie"));
  const type = request.headers.get("content-type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(type)) {
    refuseClientError("bad_type", caller);
    return answer(415);
  }
  const text = await readBoundedBody(request);
  if (text === null) {
    refuseClientError("too_large", caller);
    return answer(413);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return answer(acceptClientError(undefined, caller).status);
  }
  return answer(acceptClientError(body, caller).status);
}
