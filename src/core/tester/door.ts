import { readSessionConfig } from "../portal/config";
import { portalLog } from "../portal/log";
import { honeypotFilled, originAllowed, readBoundedBody, windowAllows } from "../portal/public-form";
import { normaliseGuestAddress } from "../guests/address";
import { createTransport, isCertainlyUndelivered, readTransportConfig, smtpCode, smtpStage, type MailTransport } from "../mail/smtp";
import { TESTER_INBOX, composeTesterMail } from "../mail/tester-mail";

// The public tester-request door (S-09): `POST /api/tester-request` as a plain `Request -> Response` function, so the
// route stays a shell. Every answer carries `Cache-Control: private, no-store`; every journal word is fixed and carries
// no address or note text. The send is synchronous (no store, so a failed `after()` would lose the request).

type Env = Record<string, string | undefined>;

export interface TesterDeps {
  env?: Env;
  now?: () => Date;
  transport?: MailTransport;
}

export const BODY_CAP = 4096;
export const NOTE_MAX = 500;
const NO_STORE = "private, no-store";
const JSON_TYPE = /^application\/json(\s*;|$)/i;
// C0 controls except TAB and LF (CR is normalised first), and DEL.
const FORBIDDEN_IN_NOTE = /[\u0000-\u0008\u000B-\u001F\u007F]/;

const answer = (status: number) => new Response(null, { status, headers: { "cache-control": NO_STORE } });
const accepted = () =>
  new Response("{}", { status: 202, headers: { "cache-control": NO_STORE, "content-type": "application/json" } });

type Word = "accepted" | "refused" | "capped" | "failed" | "uncertain" | "unavailable";
function testerLog(word: Word, detail?: string, error?: unknown) {
  portalLog(`tester_request=${word}`, { ...(detail ? { detail } : {}), ...(error === undefined ? {} : { error }), dedup: false });
}

/** The note trimmed with line breaks as `\n`, or null when it is not text, has a control character or is too long. */
function readNote(value: unknown): string | null {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const note = value.replace(/\r\n?/g, "\n").trim();
  if (FORBIDDEN_IN_NOTE.test(note) || note.length > NOTE_MAX) return null;
  return note;
}

/** `POST /api/tester-request`: JSON `{email, note?, consent: true, website}` from the landing form. */
export async function handleTesterRequest(request: Request, deps: TesterDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? (() => new Date());
  if (!JSON_TYPE.test(request.headers.get("content-type") ?? "")) {
    testerLog("refused", "reason=bad_type");
    return answer(415);
  }
  const text = await readBoundedBody(request, BODY_CAP);
  if (text === null) {
    testerLog("refused", "reason=too_large");
    return answer(413);
  }
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    body = undefined;
  }
  const fields = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  if (fields === null || typeof fields.email !== "string") {
    testerLog("refused", "reason=bad_body");
    return answer(400);
  }
  const session = readSessionConfig(env);
  const transport = readTransportConfig(env);
  if (!session.ok || !transport.ok) {
    testerLog("unavailable", "reason=config");
    return answer(503);
  }
  if (!originAllowed(request.headers.get("origin"), session.config.publicUrl, { required: true })) {
    testerLog("refused", "reason=origin");
    return answer(403);
  }
  if (honeypotFilled(fields.website)) {
    testerLog("refused", "reason=bot");
    return accepted();
  }
  if (fields.consent !== true) {
    testerLog("refused", "reason=consent");
    return answer(400);
  }
  const address = normaliseGuestAddress(fields.email);
  if (address === null) {
    testerLog("refused", "reason=invalid");
    return answer(400);
  }
  const note = readNote(fields.note);
  if (note === null) {
    testerLog("refused", "reason=note");
    return answer(400);
  }
  if (!windowAllows("tester", now().getTime())) {
    testerLog("capped", "reason=window");
    return answer(429);
  }
  let owned: MailTransport | undefined;
  try {
    const t =
      deps.transport ??
      (owned = createTransport(transport.config, { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 }));
    await t.sendMail({ from: transport.config.from, to: TESTER_INBOX, replyTo: address, ...composeTesterMail({ address, note }) });
    testerLog("accepted");
    return accepted();
  } catch (e) {
    const code = smtpCode(e);
    const smtp = code === undefined ? [] : [`smtp=${code}`];
    if (isCertainlyUndelivered(e)) {
      testerLog("failed", [...smtp, `stage=${smtpStage(e)}`].join(" "), e);
      return answer(502);
    }
    testerLog("uncertain", [...smtp, `stage=${smtpStage(e)}`].join(" "), e);
    return accepted();
  } finally {
    try {
      owned?.close?.();
    } catch {
      // nothing to do
    }
  }
}
