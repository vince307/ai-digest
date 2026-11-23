import { connection } from "next/server";
import { acceptClientError } from "../../../core/portal/client-error";
import { hasSession } from "../../../core/portal/login";
import { readSessionCookie } from "../../session";

const MAX_BYTES = 1024;
const HEADERS = { "cache-control": "no-store" };

function answer(status: number): Response {
  return new Response(null, { status, headers: HEADERS });
}

// The client error channel (OB-210). POST only; the cheap refusals (content type, size, JSON) come before the session
// read. A cookie-less caller is `anon` and opens no store. The body is validated against fixed words and never echoed.
export async function POST(request: Request): Promise<Response> {
  await connection();
  const type = request.headers.get("content-type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(type)) return answer(415);
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) return answer(413);
  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BYTES) return answer(413);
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
