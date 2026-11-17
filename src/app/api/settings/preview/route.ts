import { connection } from "next/server";
import { portalLog } from "../../../../core/portal/log";
import { hasSession } from "../../../../core/portal/login";
import { isPromptKind } from "../../../../core/settings/models";
import { runSettingsPreview, type PreviewEvent, type PreviewRequest } from "../../../../core/settings/preview";
import { itemIdFromParam } from "../../../../core/status/item-query";
import { readSessionCookie } from "../../../session";

/** 32 000 characters at up to 3 bytes each plus the JSON margin. */
const BODY_MAX_BYTES = 128 * 1024;

const json = (status: number, error: string) =>
  Response.json({ error }, { status, headers: { "cache-control": "no-store" } });

/** A refused request: the same answer as before and one fixed-word line (never the body). */
const refused = (status: number, error: string, cause: string) => {
  portalLog("settings_preview=refused", { detail: `reason=bad_request cause=${cause}`, dedup: false });
  return json(status, error);
};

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

/** The preview request from a JSON body, or null for anything outside the contract. */
function parseBody(raw: unknown): PreviewRequest | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const b = raw as Record<string, unknown>;
  if (!isPromptKind(b.kind)) return null;
  if (typeof b.itemId !== "string") return null;
  const itemId = itemIdFromParam(b.itemId);
  if (itemId === null) return null;
  if (typeof b.text !== "string" || typeof b.model !== "string") return null;
  return { kind: b.kind, itemId, text: b.text, model: b.model };
}

/** One SSE frame from an event: fixed words, ids, ISO times and the candidate summary, never an error message. */
function frame(e: PreviewEvent): string {
  let data: Record<string, unknown>;
  switch (e.type) {
    case "meta":
      data = { previewId: e.previewId, turnId: e.turnId };
      break;
    case "done":
      data = { summary: e.summary, model: e.model, stored: e.stored };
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
export async function POST(request: Request): Promise<Response> {
  await connection();
  const cookie = await readSessionCookie();
  if (cookie === null || cookie.value === "" || !hasSession(process.env, cookie.value))
    return json(401, "unauthorized");
  // CSRF: only a JSON content type, which a cross-origin page cannot send without a CORS preflight this route never answers.
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return refused(415, "unsupported_media_type", "bad_type");

  const text = await readBoundedBody(request);
  if (text === null) return refused(413, "too_large", "too_large");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return refused(400, "invalid", "bad_body");
  }
  const req = parseBody(body);
  if (req === null) return refused(400, "invalid", "bad_body");

  // Stop is two-sided: the request signal and the stream's cancel() abort here; the stopTurn action is the guarantee.
  const abort = new AbortController();
  request.signal.addEventListener("abort", () => abort.abort(), { once: true });
  if (request.signal.aborted) abort.abort();
  const enc = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let open = true;
      const emit = (e: PreviewEvent) => {
        if (!open) return;
        try {
          controller.enqueue(enc.encode(frame(e)));
        } catch {
          open = false;
        }
      };
      runSettingsPreview(process.env, req, emit, { signal: abort.signal })
        .then((r) => {
          if (r.state === "busy") emit({ type: "error", reason: "busy" });
        })
        .catch((e: unknown) => {
          portalLog("settings_preview=failed", { detail: "reason=error", error: e, dedup: false });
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
