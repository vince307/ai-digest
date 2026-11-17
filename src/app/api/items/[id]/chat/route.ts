import { connection } from "next/server";
import { runChatTurn, type TurnEvent, type TurnRequest } from "../../../../../core/chat/turn";
import { portalLog } from "../../../../../core/portal/log";
import { hasSession } from "../../../../../core/portal/login";
import { itemIdFromParam } from "../../../../../core/status/item-query";
import { readSessionCookie } from "../../../../session";

const QUESTION_MAX = 4000;
/** A request body larger than this is refused before it is parsed (a question is at most 4000 characters). */
const BODY_MAX_BYTES = 16 * 1024;

const json = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

/** A refused request: the same answer as before and one fixed-word line (an existing head, so `ssh ad-ops runs` shows it). */
const refused = (status: number, error: string, cause: string) => {
  portalLog("chat_turn=refused", { detail: `reason=bad_request cause=${cause}`, dedup: false });
  return json(status, error);
};

const positiveInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v > 0;

/** The body's text, or null when it exceeds `BODY_MAX_BYTES` (checked on the header, then while reading). */
async function readBoundedBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > BODY_MAX_BYTES) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > BODY_MAX_BYTES) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** The turn request from a JSON body, or null for anything outside the contract. */
function parseBody(raw: unknown, itemId: string): TurnRequest | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const b = raw as Record<string, unknown>;
  if (b.threadId !== undefined && !positiveInt(b.threadId)) return null;
  if (b.regenerateOf !== undefined && !positiveInt(b.regenerateOf)) return null;
  if ((b.question === undefined) === (b.regenerateOf === undefined)) return null;
  const req: TurnRequest = { itemId };
  if (b.threadId !== undefined) req.threadId = b.threadId as number;
  if (b.regenerateOf !== undefined) {
    if (b.threadId === undefined) return null;
    req.regenerateOf = b.regenerateOf as number;
  } else {
    if (typeof b.question !== "string") return null;
    const len = b.question.trim().length;
    if (len < 1 || len > QUESTION_MAX) return null;
    req.question = b.question;
  }
  return req;
}

/** One SSE frame from a turn event: only fixed words, ids, ISO times and model text, never an error message. */
function frame(e: TurnEvent): string {
  let data: Record<string, unknown>;
  switch (e.type) {
    case "meta":
      data = { threadId: e.threadId, messageId: e.messageId, turnId: e.turnId };
      break;
    case "delta":
      data = { text: e.text };
      break;
    case "done":
      data = {};
      break;
    case "paused":
      data = { reason: e.reason, ...(e.until ? { until: e.until.toISOString() } : {}) };
      break;
    case "stopped":
    case "error":
      data = { reason: e.reason };
      break;
  }
  return `event: ${e.type}\ndata: ${JSON.stringify(data)}\n\n`;
}

// Session first, like every portal route (the proxy gate answers 401 to an anonymous /api request before this runs).
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  await connection();
  const cookie = await readSessionCookie();
  if (cookie === null || cookie.value === "" || !hasSession(process.env, cookie.value))
    return json(401, "unauthorized");
  // CSRF: the session cookie is SameSite=Lax, which a sibling subdomain still counts as same-site. A JSON content
  // type cannot be sent cross-origin without a CORS preflight this route never answers, so only the portal's own
  // page can start a turn (Server Actions get the same guarantee from Next's Origin check).
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return refused(415, "unsupported_media_type", "bad_type");

  const itemId = itemIdFromParam((await ctx.params).id);
  if (itemId === null) return json(404, "not_found");
  const text = await readBoundedBody(request);
  if (text === null) return refused(413, "too_large", "too_large");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refused(400, "invalid", "bad_body");
  }
  const req = parseBody(body, itemId);
  if (req === null) return refused(400, "invalid", "bad_body");

  // Stop is two-sided: the request signal and the stream's cancel() abort here; the stopTurn action is the guarantee.
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });
  if (request.signal.aborted) abort.abort();
  const enc = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      const emit = (e: TurnEvent) => {
        if (!open) return;
        try {
          controller.enqueue(enc.encode(frame(e)));
        } catch {
          open = false;
        }
      };
      runChatTurn(process.env, req, emit, { signal: abort.signal })
        .then((r) => {
          if (r.state === "busy") emit({ type: "error", reason: "busy" });
        })
        .catch((e: unknown) => {
          portalLog("chat_turn=error", { detail: "reason=error", error: e, dedup: false });
          emit({ type: "error", reason: "error" });
        })
        .finally(() => {
          if (!open) return;
          open = false;
          try {
            controller.close();
          } catch {
            // already closed by a cancel
          }
        });
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, {
    headers: { "content-type": "text/event-stream", "cache-control": "no-store" },
  });
}
