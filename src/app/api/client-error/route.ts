import { connection } from "next/server";
import { acceptClientError, refuseClientError } from "../../../core/portal/client-error";
import { hasSession } from "../../../core/portal/login";
import { readSessionCookie } from "../../session";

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

// The client error channel (OB-210). POST only; the cheap refusals (content type, size, JSON) come before the session
// read. A cookie-less caller is `anon` and opens no store. The body is validated against fixed words and never echoed.
export async function POST(request: Request): Promise<Response> {
  await connection();
  const type = request.headers.get("content-type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(type)) {
    // Refused before the session read, so the caller class is unknown: logged as anon, like an unparseable body.
    refuseClientError("bad_type", "anon");
    return answer(415);
  }
  const text = await readBoundedBody(request);
  if (text === null) {
    refuseClientError("too_large", "anon");
    return answer(413);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    // Unparseable: refused before any session read (the caller class is unknown, so it is logged as anon).
    return answer(acceptClientError(undefined, "anon").status);
  }
  const cookie = await readSessionCookie();
  const caller = cookie !== null && cookie.value !== "" && hasSession(process.env, cookie.value) ? "owner" : "anon";
  return answer(acceptClientError(body, caller).status);
}
