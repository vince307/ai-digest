import { existsSync } from "node:fs";
import {
  confirm,
  counts,
  newsletterDbPath,
  openNewsletterWriter,
  prune,
  recordSignup,
  removeByAddress,
  unsubscribe,
  withNewsletterRead,
} from "../db/newsletter";
import type { Db } from "../db/open";
import { isBusyCode } from "../db/read-only";
import { normaliseGuestAddress } from "../guests/address";
import { composeConfirmMail } from "../mail/newsletter-mail";
import { createTransport, readTransportConfig, smtpCode, type MailTransport } from "../mail/smtp";
import { readSessionConfig } from "../portal/config";
import { describeDbError } from "../portal/log";

type Env = Record<string, string | undefined>;

/** Same bound as the login token (`MAX_TOKEN_LENGTH` in `portal/login.ts`). */
const MAX_TOKEN_LENGTH = 200;

/**
 * The one set of newsletter operations: the public routes, the owner's action and the `newsletter` CLI all call these
 * (FR-015). No operation logs or returns an address. Confirm, unsubscribe, remove, counts and prune never create the file.
 */
export interface NewsletterDeps {
  now?: () => Date;
  /** The mail transport; default is the SMTP transport of the process variables. */
  transport?: MailTransport;
  /** Test seam: replaces `openNewsletterWriter`. */
  openWriter?: (env: Env) => Db;
  /** Called with every store fault an operation swallowed into `unavailable`, `busy` or `failed`, so the door can journal its name and code. */
  onFault?: (error: unknown) => void;
  /** Called with why a token or remove operation answered without a store: no root (`failed`) or no file (the absent value). */
  onReason?: (reason: "no_root" | "no_store") => void;
}

export type SmtpStage = "mail" | "rcpt" | "data" | "auth" | "conn" | "other";
export type SendResult = { ok: true } | { ok: false; smtp?: string; rejected?: boolean; stage?: SmtpStage; error?: unknown };
export interface SignupOutcome {
  answer: "accepted" | "capped" | "unavailable" | "invalid";
  /** Present only when a mail is due; the route runs it after the answer. */
  send?: () => Promise<SendResult>;
}
export type TokenResult = "ok" | "expired" | "unknown" | "full" | "busy" | "failed";
export type RemoveResult = "ok" | "not_found" | "invalid" | "busy" | "failed";
export interface CountsView {
  state: "absent" | "ok" | "busy" | "unavailable";
  confirmed: number;
  pending: number;
  /** `<Name> <CODE>` of a writer fault (fixed words only). */
  fault?: string;
}
export interface PruneView extends CountsView {
  deleted: number;
}

const nowOf = (deps: NewsletterDeps) => (deps.now ?? (() => new Date()))();
const isBusy = (e: unknown) => {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && isBusyCode(code);
};
const tokenOk = (t: unknown): t is string => typeof t === "string" && t.length > 0 && t.length <= MAX_TOKEN_LENGTH;
const fileExists = (env: Env) => {
  const path = newsletterDbPath(env);
  return path !== null && existsSync(path);
};
const writer = (env: Env, deps: NewsletterDeps) => (deps.openWriter ?? openNewsletterWriter)(env);

const commandOf = (e: unknown) => {
  const c = (e as { command?: unknown } | null)?.command;
  return typeof c === "string" ? c : undefined;
};
function stageOf(e: unknown): SmtpStage {
  const code = (e as { code?: unknown } | null)?.code;
  const c = typeof code === "string" ? code : "";
  const command = commandOf(e) ?? "";
  if (c === "EAUTH" || command.startsWith("AUTH")) return "auth";
  if (command === "MAIL FROM") return "mail";
  if (command === "RCPT TO") return "rcpt";
  if (command === "DATA") return "data";
  if (/^(ECONN|ESOCKET|ETIMEDOUT|ETLS|EDNS)/.test(c)) return "conn";
  return "other";
}

/**
 * Records one sign-up and returns the answer for the route. Order: address shape, configuration (before any store
 * access, so a misconfigured server answers the same for every address), then the store's caps and lookup.
 */
export async function signup(env: Env, input: { address: unknown }, deps: NewsletterDeps = {}): Promise<SignupOutcome> {
  const address = normaliseGuestAddress(input.address);
  if (address === null) return { answer: "invalid" };
  const session = readSessionConfig(env);
  const transport = readTransportConfig(env);
  if (!session.ok || !transport.ok) return { answer: "unavailable" };
  let result: ReturnType<typeof recordSignup>;
  try {
    result = recordSignup(writer(env, deps), address, nowOf(deps));
  } catch (e) {
    deps.onFault?.(e);
    return { answer: "unavailable" };
  }
  if (result.kind === "capped" || result.kind === "full_pending") return { answer: "capped" };
  if (result.kind === "quiet") return { answer: "accepted" };
  const base = session.config.publicUrl;
  const mail = composeConfirmMail({
    confirmUrl: `${base}/newsletter/confirm?token=${result.confirmToken}`,
    unsubscribeUrl: `${base}/newsletter/unsubscribe?token=${result.unsubscribeToken}`,
  });
  const send = async (): Promise<SendResult> => {
    let owned: MailTransport | undefined;
    try {
      const t = deps.transport ?? (owned = createTransport(transport.config));
      await t.sendMail({ from: transport.config.from, to: address, ...mail });
      return { ok: true };
    } catch (e) {
      const code = smtpCode(e);
      const smtp = code === undefined ? {} : { smtp: String(code) };
      // Only a recipient refusal is the visitor's problem; a sender, DATA, auth or connection fault is ours (OB-383).
      if (commandOf(e) === "RCPT TO" && code !== undefined && code >= 550 && code <= 554) return { ok: false, ...smtp, rejected: true };
      return { ok: false, ...smtp, stage: stageOf(e), error: e };
    } finally {
      try {
        owned?.close?.();
      } catch {
        // nothing to do
      }
    }
  };
  return { answer: "accepted", send };
}

function withWriter<T>(env: Env, deps: NewsletterDeps, absent: T, run: (db: Db, now: Date) => T): T | "busy" | "failed" {
  if (deps.openWriter === undefined) {
    const path = newsletterDbPath(env);
    if (path === null) {
      deps.onReason?.("no_root");
      return "failed";
    }
    if (!existsSync(path)) {
      deps.onReason?.("no_store");
      return absent;
    }
  }
  try {
    return run(writer(env, deps), nowOf(deps));
  } catch (e) {
    deps.onFault?.(e);
    return isBusy(e) ? "busy" : "failed";
  }
}

/** Confirms by token. A store that does not exist knows no token. */
export function confirmSubscription(env: Env, token: unknown, deps: NewsletterDeps = {}): TokenResult {
  if (!tokenOk(token)) return "unknown";
  return withWriter<TokenResult>(env, deps, "unknown", (db, now) => confirm(db, token, now));
}

/** Deletes the subscriber holding this unsubscribe token. */
export function unsubscribeSubscription(env: Env, token: unknown, deps: NewsletterDeps = {}): TokenResult {
  if (!tokenOk(token)) return "unknown";
  return withWriter<TokenResult>(env, deps, "unknown", (db) => unsubscribe(db, token));
}

/** The owner's removal (portal action and CLI): by the typed address. */
export function removeSubscriber(env: Env, typed: unknown, deps: NewsletterDeps = {}): RemoveResult {
  const address = normaliseGuestAddress(typed);
  if (address === null) return "invalid";
  return withWriter<RemoveResult>(env, deps, "not_found", (db) => removeByAddress(db, address));
}

/** Confirmed and unexpired pending rows; never throws and never creates the file. */
export function subscriberCounts(env: Env, deps: NewsletterDeps = {}): CountsView {
  const r = withNewsletterRead(env, (db) => counts(db, nowOf(deps)));
  if (r.ok) return { state: "ok", ...r.value };
  return { state: r.state === "none" ? "absent" : r.state, confirmed: 0, pending: 0 };
}

/** Retention: drops expired pending rows; the counts are those left. An absent store is `absent` and stays absent. */
export function pruneNewsletter(env: Env, deps: NewsletterDeps = {}): PruneView {
  if (!fileExists(env) && deps.openWriter === undefined) return { state: "absent", deleted: 0, confirmed: 0, pending: 0 };
  try {
    const db = writer(env, deps);
    const now = nowOf(deps);
    const { deleted } = prune(db, now);
    return { state: "ok", deleted, ...counts(db, now) };
  } catch (e) {
    return { state: isBusy(e) ? "busy" : "unavailable", deleted: 0, confirmed: 0, pending: 0, fault: describeDbError(e) };
  }
}
