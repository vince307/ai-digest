import { isBusyCode } from "../db/read-only";
import type { Db } from "../db/open";
import { LOGIN_TOKEN_TTL_MIN } from "../db/portal-auth";
import { composeDemoLinkMail } from "../mail/demo-mail";
import { createTransport, readTransportConfig, smtpCode, smtpCommand, smtpStage, type MailTransport } from "../mail/smtp";
import { demoEnabled, readSessionConfig } from "../portal/config";
import { portalLog } from "../portal/log";
import { JSON_TYPE, NO_STORE, accepted, answer, honeypotFilled, originAllowed, originCause, readBoundedBody, windowAllows } from "../portal/public-form";
import { normaliseGuestAddress } from "../guests/address";
import { requestDemoLink } from "./operations";

// The public demo door (demo-account, FR-030): `GET|POST /api/demo/request` as plain functions, so the route stays a
// shell. Every answer carries `Cache-Control: private, no-store`; every journal word is fixed and carries no address,
// token or body text. The door reveals only open/closed and accepted/full; the contact is written only past every check
// and the mail goes after the answer (`schedule`).

type Env = Record<string, string | undefined>;

export interface DemoDoorDeps {
  env?: Env;
  now?: () => Date;
  /** Runs the mail after the answer (the route passes `after`); default: started at once, never awaited. */
  schedule?: (task: () => Promise<void>) => void;
  transport?: MailTransport;
  /** Test seam: replaces the store's writer. */
  openWriter?: (env: Env) => Db;
}

export const BODY_CAP = 1024;

type Word = "accepted" | "refused" | "capped" | "failed" | "rejected" | "unavailable";
function demoLog(word: Word, detail?: string, error?: unknown) {
  portalLog(`demo_request=${word}`, { ...(detail ? { detail } : {}), ...(error === undefined ? {} : { error }), dedup: false });
}

/** The store-fault line: busy is a state, anything else a fault with its name and code. */
function onStoreFault(e: unknown) {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code === "string" && isBusyCode(code)) portalLog("demo_db=busy", { dedup: false });
  else portalLog("demo_db=error", { error: e, dedup: false });
}

const full = () =>
  new Response(JSON.stringify({ state: "full" }), { status: 429, headers: { "cache-control": NO_STORE, "content-type": "application/json" } });

/** `GET /api/demo/request`: whether the door is open. Reads the switch only, never a store. */
export function demoDoorStatus(env: Env = process.env): Response {
  return new Response(JSON.stringify({ open: demoEnabled(env) }), {
    status: 200,
    headers: { "cache-control": NO_STORE, "content-type": "application/json" },
  });
}

/** `POST /api/demo/request`: JSON `{email, consent: true, website}` from the landing block. */
export async function handleDemoRequest(request: Request, deps: DemoDoorDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? (() => new Date());
  if (!demoEnabled(env)) {
    demoLog("refused", "reason=disabled");
    return answer(404);
  }
  if (!JSON_TYPE.test(request.headers.get("content-type") ?? "")) {
    demoLog("refused", "reason=bad_type");
    return answer(415);
  }
  const text = await readBoundedBody(request, BODY_CAP);
  if (text === null) {
    demoLog("refused", "reason=too_large");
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
    demoLog("refused", "reason=bad_body");
    return answer(400);
  }
  const session = readSessionConfig(env);
  const transport = readTransportConfig(env);
  if (!session.ok || !transport.ok) {
    demoLog("unavailable", "reason=config");
    return answer(503);
  }
  // The honeypot before the origin: a bot that fills it is a bot, never an origin mismatch in the daily count.
  if (honeypotFilled(fields.website)) {
    demoLog("refused", "reason=bot");
    return accepted();
  }
  if (!originAllowed(request.headers.get("origin"), session.config.publicUrl, { required: true })) {
    demoLog("refused", `reason=origin cause=${originCause(request.headers.get("origin"), session.config.publicUrl)}`);
    return answer(403);
  }
  if (fields.consent !== true) {
    demoLog("refused", "reason=consent");
    return answer(400);
  }
  const address = normaliseGuestAddress(fields.email);
  if (address === null) {
    demoLog("refused", "reason=invalid");
    return answer(400);
  }
  if (!windowAllows("demo", now().getTime())) {
    demoLog("capped", "reason=window");
    return full();
  }
  const outcome = requestDemoLink(env, address, { now, onFault: onStoreFault, ...(deps.openWriter ? { openWriter: deps.openWriter } : {}) });
  if (outcome.answer === "capped") {
    demoLog("capped", `reason=${outcome.reason}`);
    return full();
  }
  if (outcome.answer !== "ok") {
    demoLog("unavailable", "reason=store");
    return answer(503);
  }
  demoLog("accepted");
  const link = `${session.config.publicUrl}/login/verify?token=${outcome.token}`;
  const task = async () => {
    let owned: MailTransport | undefined;
    try {
      const t =
        deps.transport ??
        (owned = createTransport(transport.config, { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 }));
      await t.sendMail({ from: transport.config.from, to: address, ...composeDemoLinkMail({ link, ttlMinutes: LOGIN_TOKEN_TTL_MIN }) });
    } catch (e) {
      const code = smtpCode(e);
      const smtp = code === undefined ? [] : [`smtp=${code}`];
      if (smtpCommand(e) === "RCPT TO" && code !== undefined && code >= 550 && code <= 554) demoLog("rejected", smtp.join(" ") || undefined);
      else demoLog("failed", [...smtp, `stage=${smtpStage(e)}`].join(" "), e);
    } finally {
      try {
        owned?.close?.();
      } catch {
        // nothing to do
      }
    }
  };
  (deps.schedule ?? ((t) => void t().catch(() => undefined)))(task);
  return accepted();
}
