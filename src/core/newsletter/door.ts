import { readSessionConfig } from "../portal/config";
import { isBusyCode } from "../db/read-only";
import { portalLog } from "../portal/log";
import { honeypotFilled, originAllowed, readBoundedBody, windowAllows } from "../portal/public-form";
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
const NO_STORE = "private, no-store";
const JSON_TYPE = /^application\/json(\s*;|$)/i;
const FORM_TYPE = /^application\/x-www-form-urlencoded(\s*;|$)/i;

const answer = (status: number, extra: Record<string, string> = {}) =>
  new Response(null, { status, headers: { "cache-control": NO_STORE, ...extra } });
const accepted = () =>
  new Response("{}", { status: 202, headers: { "cache-control": NO_STORE, "content-type": "application/json" } });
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
  // Configuration before the origin check and any store access: a misconfigured server answers the same for every
  // address, so the answer is no oracle on what the store holds (plan-review F2).
  const session = readSessionConfig(env);
  const transport = readTransportConfig(env);
  if (!session.ok || !transport.ok) {
    signupLog("unavailable", "reason=config");
    return answer(503);
  }
  if (!originAllowed(request.headers.get("origin"), session.config.publicUrl, { required: true })) {
    signupLog("refused", "reason=origin");
    return answer(403);
  }
  if (honeypotFilled(fields.website)) {
    signupLog("refused", "reason=bot");
    return accepted();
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

function doorLog(kind: Kind, word: string, reason?: string) {
  portalLog(`newsletter_${kind}=${word}`, { ...(reason ? { detail: `reason=${reason}` } : {}), dedup: false });
}

const STATE: Record<Kind, Record<TokenResult, string>> = {
  confirm: { ok: "ok", expired: "invalid", unknown: "invalid", full: "full", busy: "error", failed: "error" },
  unsubscribe: { ok: "done", expired: "done", unknown: "done", full: "done", busy: "error", failed: "error" },
};

/** `POST /api/newsletter/confirm|unsubscribe`: the mailed page's native form (`token`), answered by a relative 303. */
export async function handleDoor(kind: Kind, request: Request, deps: DoorDeps = {}): Promise<Response> {
  const env = deps.env ?? process.env;
  const now = deps.now ?? (() => new Date());
  // A relative Location, set directly: the standalone server's loopback origin must never leak (plan-review F3).
  const page = (state: string) => see(`/newsletter/${kind}?state=${state}`);
  if (!FORM_TYPE.test(request.headers.get("content-type") ?? "")) {
    doorLog(kind, "refused", "bad_type");
    return answer(415);
  }
  const text = await readBoundedBody(request, BODY_CAP);
  if (text === null) {
    doorLog(kind, "refused", "too_large");
    return answer(413);
  }
  const session = readSessionConfig(env);
  if (!session.ok) {
    doorLog(kind, "refused", "config");
    return page("error");
  }
  // A missing Origin or the literal `null` passes: the pages send `Referrer-Policy: no-referrer`, under which a native
  // form POST carries `Origin: null`. The token is the capability here (plan-review F1).
  if (!originAllowed(request.headers.get("origin"), session.config.publicUrl, { required: false })) {
    doorLog(kind, "refused", "origin");
    return answer(403);
  }
  const token = new URLSearchParams(text).get("token") ?? "";
  const operation = kind === "confirm" ? (deps.ops?.confirmSubscription ?? realConfirm) : (deps.ops?.unsubscribeSubscription ?? realUnsubscribe);
  let reason: string | undefined;
  const result = operation(env, token, { now, onFault: onStoreFault, onReason: (r) => void (reason = r) });
  // The window counts only a token the store did not take (unknown or expired), after the store answered: a valid link
  // always works, so a flood of junk tokens can never block a real unsubscribe (PRD v4 „wypis zawsze działa”).
  if ((result === "unknown" || result === "expired") && !windowAllows("newsletter_door", now().getTime())) {
    doorLog(kind, "refused", "window");
    return answer(429);
  }
  doorLog(kind, result, reason);
  return page(STATE[kind][result]);
}
