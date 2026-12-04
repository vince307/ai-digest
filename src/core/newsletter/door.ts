import { readSessionConfig } from "../portal/config";
import { isBusyCode } from "../db/read-only";
import { portalLog } from "../portal/log";
import { JSON_TYPE, accepted, answer, honeypotFilled, originAllowed, originCause, readBoundedBody, windowAllows } from "../portal/public-form";
import { normaliseGuestAddress } from "../guests/address";
import { readTransportConfig, type MailTransport } from "../mail/smtp";
import {
  confirmSubscription as realConfirm,
  signup as realSignup,
  unsubscribeSubscription as realUnsubscribe,
  type NewsletterDeps,
  type SignupOutcome,
  type TokenResult,
} from "./operations";

// The public newsletter door: the three logged-out writes as plain `Request -> Response` functions, so the route
// files stay thin shells (they only add `connection()` and `after()`). Every answer carries `Cache-Control: private,
// no-store`; every journal word is fixed and carries no address, token or body text.

type Env = Record<string, string | undefined>;

export interface DoorDeps {
  env?: Env;
  now?: () => Date;
  /** Runs the mail after the answer (the route passes `after`); default: started at once, never awaited. */
  schedule?: (task: () => Promise<void>) => void;
  transport?: MailTransport;
  /** Test seam: replaces the operations. */
  ops?: {
    signup?: (env: Env, input: { address: unknown }, deps?: NewsletterDeps) => Promise<SignupOutcome>;
    confirmSubscription?: (env: Env, token: unknown, deps?: NewsletterDeps) => TokenResult;
    unsubscribeSubscription?: (env: Env, token: unknown, deps?: NewsletterDeps) => TokenResult;
  };
}

const BODY_CAP = 1024;
const FORM_TYPE = /^application\/x-www-form-urlencoded(\s*;|$)/i;
const MULTIPART_TYPE = /^multipart\/form-data(\s*;|$)/i;

const see = (location: string) => answer(303, { location });

function signupLog(word: "accepted" | "refused" | "capped" | "failed" | "rejected" | "unavailable", detail?: string, error?: unknown) {
  portalLog(`newsletter_signup=${word}`, { ...(detail ? { detail } : {}), ...(error === undefined ? {} : { error }), dedup: false });
}

/** The one store-fault line of the sign-up and both doors: busy is a state, anything else is a fault with its name and code. */
function onStoreFault(e: unknown) {
  const code = (e as { code?: unknown } | null)?.code;
  if (typeof code === "string" && isBusyCode(code)) portalLog("newsletter_db=busy", { dedup: false });
  else portalLog("newsletter_db=error", { error: e });
}

/** `POST /api/newsletter/subscribe`: JSON `{email, consent: true, website}` from the landing form. */
export async function handleSubscribe(request: Request, deps: DoorDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? (() => new Date());
  if (!JSON_TYPE.test(request.headers.get("content-type") ?? "")) {
    signupLog("refused", "reason=bad_type");
    return answer(415);
  }
  const text = await readBoundedBody(request, BODY_CAP);
  if (text === null) {
    signupLog("refused", "reason=too_large");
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
    signupLog("refused", "reason=bad_body");
    return answer(400);
  }
  // Configuration before the honeypot, the origin check and any store access: a misconfigured server answers the same for every
  // address, so the answer is no oracle on what the store holds (plan-review F2).
  const session = readSessionConfig(env);
  const transport = readTransportConfig(env);
  if (!session.ok || !transport.ok) {
    signupLog("unavailable", "reason=config");
    return answer(503);
  }
  // The honeypot before the origin: a bot that fills it is a bot, never an origin mismatch in the daily count.
  if (honeypotFilled(fields.website)) {
    signupLog("refused", "reason=bot");
    return accepted();
  }
  if (!originAllowed(request.headers.get("origin"), session.config.publicUrl, { required: true })) {
    signupLog("refused", `reason=origin cause=${originCause(request.headers.get("origin"), session.config.publicUrl)}`);
    return answer(403);
  }
  if (fields.consent !== true) {
    signupLog("refused", "reason=consent");
    return answer(400);
  }
  const address = normaliseGuestAddress(fields.email);
  if (address === null) {
    signupLog("refused", "reason=invalid");
    return answer(400);
  }
  if (!windowAllows("newsletter", now().getTime())) {
    signupLog("capped", "reason=window");
    return answer(429);
  }
  const operation = deps.ops?.signup ?? realSignup;
  const outcome = await operation(
    env,
    { address },
    {
      now,
      ...(deps.transport ? { transport: deps.transport } : {}),
      onFault: onStoreFault,
    },
  );
  if (outcome.answer === "invalid") {
    signupLog("refused", "reason=invalid");
    return answer(400);
  }
  if (outcome.answer === "capped") {
    signupLog("capped", "reason=global");
    return answer(429);
  }
  if (outcome.answer === "unavailable") {
    signupLog("unavailable", "reason=store");
    return answer(503);
  }
  const send = outcome.send;
  if (send === undefined) {
    signupLog("accepted", "reason=quiet");
    return accepted();
  }
  signupLog("accepted");
  const task = async () => {
    const result = await send();
    if (result.ok) return;
    const smtp = result.smtp === undefined ? [] : [`smtp=${result.smtp}`];
    if (result.rejected) signupLog("rejected", smtp.join(" ") || undefined);
    else signupLog("failed", [...smtp, `stage=${result.stage ?? "other"}`].join(" "), result.error);
  };
  (deps.schedule ?? ((t) => void t().catch(() => undefined)))(task);
  return accepted();
}

type Kind = "confirm" | "unsubscribe";

/** `via` is set only for the unsubscribe door (every line of it, refusals included) and always comes last (OB-429). */
function doorLog(kind: Kind, word: string, reason?: string, via?: "one_click" | "page") {
  const detail = [...(reason ? [`reason=${reason}`] : []), ...(via ? [`via=${via}`] : [])].join(" ");
  portalLog(`newsletter_${kind}=${word}`, { ...(detail ? { detail } : {}), dedup: false });
}

const STATE: Record<Kind, Record<TokenResult, string>> = {
  confirm: { ok: "ok", expired: "invalid", unknown: "invalid", full: "full", busy: "error", failed: "error" },
  unsubscribe: { ok: "done", expired: "done", unknown: "done", full: "done", busy: "error", failed: "error" },
};

/** True when the bounded body (urlencoded, or multipart for the one-click branch) carries `List-Unsubscribe=One-Click`. */
async function oneClickField(text: string, contentType: string, multipart: boolean): Promise<boolean> {
  try {
    if (!multipart) return new URLSearchParams(text).get("List-Unsubscribe") === "One-Click";
    const form = await new Response(text, { headers: { "content-type": contentType } }).formData();
    return form.get("List-Unsubscribe") === "One-Click";
  } catch {
    return false;
  }
}

/** `POST /api/newsletter/confirm|unsubscribe`: the mailed page's native form (`token`), answered by a relative 303. */
export async function handleDoor(kind: Kind, request: Request, deps: DoorDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? (() => new Date());
  // A relative Location, set directly: the standalone server's loopback origin must never leak (plan-review F3).
  const page = (state: string) => see(`/newsletter/${kind}?state=${state}`);
  const contentType = request.headers.get("content-type") ?? "";
  // The query token alone says the provider used the header URI (RFC 8058), whatever the body carries or the refusal is.
  const queryToken = kind === "unsubscribe" ? new URL(request.url).searchParams.get("token") : null;
  const via = kind === "unsubscribe" ? (queryToken !== null ? "one_click" : "page") : undefined;
  const multipart = kind === "unsubscribe" && MULTIPART_TYPE.test(contentType);
  if (!FORM_TYPE.test(contentType) && !multipart) {
    doorLog(kind, "refused", "bad_type", via);
    return answer(415);
  }
  const text = await readBoundedBody(request, BODY_CAP);
  if (text === null) {
    doorLog(kind, "refused", "too_large", via);
    return answer(413);
  }
  const session = readSessionConfig(env);
  if (!session.ok) {
    doorLog(kind, "refused", "config", via);
    return page("error");
  }
  // A missing Origin or the literal `null` passes: the pages send `Referrer-Policy: no-referrer`, under which a native
  // form POST carries `Origin: null`. The token is the capability here (plan-review F1).
  if (!originAllowed(request.headers.get("origin"), session.config.publicUrl, { required: false })) {
    doorLog(kind, "refused", `origin cause=${originCause(request.headers.get("origin"), session.config.publicUrl)}`, via);
    return answer(403);
  }
  // RFC 8058 one-click (unsubscribe only): the header URI carries the token in the query, the body the marker field.
  const oneClick = queryToken !== null && (await oneClickField(text, contentType, multipart));
  if (multipart && !oneClick) {
    doorLog(kind, "refused", "bad_type", via);
    return answer(415);
  }
  const token = oneClick ? queryToken : (new URLSearchParams(text).get("token") ?? "");
  const operation = kind === "confirm" ? (deps.ops?.confirmSubscription ?? realConfirm) : (deps.ops?.unsubscribeSubscription ?? realUnsubscribe);
  let reason: string | undefined;
  const result = operation(env, token, { now, onFault: onStoreFault, onReason: (r) => void (reason = r) });
  // The window counts only a token the store did not take (unknown or expired), after the store answered: a valid link
  // always works, so a flood of junk tokens can never block a real unsubscribe (PRD v4 „wypis zawsze działa”).
  if ((result === "unknown" || result === "expired") && !windowAllows("newsletter_door", now().getTime())) {
    doorLog(kind, "refused", "window", via);
    return answer(429);
  }
  // A query token the body does not back with the marker field is named (joined with a store reason by `+`, so the line keeps one
  // `reason=` word); the answer stays the page's (OB-429).
  const named = queryToken !== null && !oneClick ? [reason, "no_one_click_field"].filter(Boolean).join("+") : reason;
  doorLog(kind, result, named, via);
  // A one-click that hit a busy or failed store is retryable by the provider only on a 5xx; every other result is final (OB-420).
  if (oneClick) return result === "busy" || result === "failed" ? answer(503) : answer(200);
  return page(STATE[kind][result]);
}

/** `GET /api/newsletter/unsubscribe?token=…`: a mail client without one-click lands on the confirm page; a GET never mutates. */
export function unsubscribeGet(request: Request): Response {
  const token = new URL(request.url).searchParams.get("token");
  const target = token === null || token === "" ? "/newsletter/unsubscribe" : `/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
  return answer(303, { location: target, "referrer-policy": "no-referrer" });
}
