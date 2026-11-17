import { beginSend, finishSend, readShare, saveDraft, settleStaleShares } from "../db/share";
import { warsawDate } from "../digest/week";
import { composeShareMail } from "../mail/share-mail";
import { createTransport, isCertainlyUndelivered, readTransportConfig, type MailTransport } from "../mail/smtp";
import { portalLog, type LogDeps } from "../portal/log";
import { readItem as defaultReadItem, type ItemResult } from "../status/items";
import { checkMarkdown, checkSubject, parseRecipients, SENDS_PER_DAY } from "./rules";

type Env = Record<string, string | undefined>;
type Source = { title: string; url: string };

export type SendResult =
  | { status: "sent"; messageId: string }
  | { status: "partial"; messageId: string; accepted: number; total: number; rejected: string[] }
  | { status: "invalid"; field: "recipients" | "subject" | "markdown"; reason: string; invalid?: string[] }
  | { status: "cap" }
  | { status: "smtp_unconfigured"; names: string[] }
  | { status: "failed" }
  | { status: "uncertain" }
  | { status: "busy" }
  | { status: "not_found" }
  | { status: "closed" };

export interface SendDeps {
  transport?: MailTransport;
  /** Builds the transport when `transport` is not given (tests); defaults to the nodemailer one. */
  makeTransport?: (config: Parameters<typeof createTransport>[0]) => MailTransport;
  now?: () => Date;
  readItem?: (env: Env, id: string, now: Date) => ItemResult;
  log?: LogDeps;
}
export interface DraftInput {
  itemId: string;
  shareId: number;
  subject: string;
  markdown: string;
  recipientsText: string;
}
export interface SendInput extends DraftInput {
  confirmUncertain?: boolean;
}

/** The UTC instant of 00:00 Warsaw time on the Warsaw calendar day of `now` (the daily send cap counts from it). */
export function warsawDayStart(now: Date): Date {
  const day = warsawDate(now.toISOString());
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  for (const offsetHours of [1, 2]) {
    const t = Date.UTC(y, m - 1, d, -offsetHours);
    if (warsawDate(new Date(t).toISOString()) === day && warsawDate(new Date(t - 1).toISOString()) !== day) return new Date(t);
  }
  return new Date(Date.UTC(y, m - 1, d));
}

/** `portal: share_send=<word> recipients=<n>`: a count and a fixed word, never an address, subject or body. */
function logSend(outcome: string, count: number, deps: SendDeps, error?: unknown, extra = ""): void {
  portalLog(`share_send=${outcome}`, { detail: `recipients=${count}${extra}`, ...(error !== undefined ? { error } : {}), dedup: false }, deps.log);
}

/** ` smtp=<3-digit reply code>` of a refusal that carries one, else nothing (a number, never reply text). */
function smtpWord(e: unknown): string {
  const code = (e as { responseCode?: unknown } | null)?.responseCode;
  return typeof code === "number" && Number.isInteger(code) && code >= 100 && code <= 599 ? ` smtp=${code}` : "";
}

/** A store error after the send began: its own line, so the send line keeps the SMTP outcome. */
function logStore(e: unknown, deps: SendDeps): void {
  portalLog("share_db=error", { error: e, dedup: false }, deps.log);
}

function sourceOf(env: Env, itemId: string, now: Date, deps: SendDeps): Source | null {
  try {
    const r = (deps.readItem ?? ((e, id, n) => defaultReadItem(e, id, n)))(env, itemId, now);
    return r.state === "ok" ? { title: r.item.title, url: r.item.url } : null;
  } catch {
    return null;
  }
}

function checkFields(input: { subject: string; markdown: string }): SendResult | null {
  if (!checkSubject(input.subject)) return { status: "invalid", field: "subject", reason: "subject" };
  if (!checkMarkdown(input.markdown)) return { status: "invalid", field: "markdown", reason: "markdown" };
  return null;
}

/**
 * Sends a draft by mail. Order: settle stale rows, tie the share to the item, rules, SMTP configuration, compose, then the
 * send lock (cap count and `draft`/`uncertain` -> `sending` in one transaction), the mail, and the outcome. A certain
 * refusal returns the row to `draft` (not counted); anything else is `uncertain` and resends only with the owner's confirm.
 */
export async function sendShare(env: Env, input: SendInput, deps: SendDeps = {}): Promise<SendResult> {
  const now = (deps.now ?? (() => new Date()))();
  let count = 0;
  let owned: MailTransport | undefined;
  try {
    settleStaleShares(env, now);
    const share = readShare(env, input.shareId);
    if (!share || share.itemId !== input.itemId) return done("refused", { status: "not_found" });
    // `sending` (and an unconfirmed `uncertain`) fall through to the send lock: the database transition is the one guard.
    if (share.status !== "draft" && share.status !== "uncertain" && share.status !== "sending") return done("refused", { status: "closed" });

    const bad = checkFields(input);
    if (bad) return done("refused", bad);
    const rcpt = parseRecipients(input.recipientsText);
    if (!rcpt.ok) {
      return done("refused", { status: "invalid", field: "recipients", reason: rcpt.reason, ...(rcpt.invalid ? { invalid: rcpt.invalid } : {}) });
    }
    count = rcpt.list.length;

    const cfg = readTransportConfig(env);
    if (!cfg.ok) return done("refused", { status: "smtp_unconfigured", names: cfg.problems });
    const source = sourceOf(env, input.itemId, now, deps);
    if (!source) return done("refused", { status: "not_found" });
    const mail = composeShareMail({ subject: input.subject, markdown: input.markdown, language: share.language, source });

    // Before the lock: a transport that cannot be built must leave the row exactly as it was.
    let transport: MailTransport;
    try {
      transport = deps.transport ?? (owned = (deps.makeTransport ?? createTransport)(cfg.config));
    } catch (e) {
      logSend("failed", count, deps, e);
      return { status: "failed" };
    }

    const lock = beginSend(
      env,
      share.id,
      { subject: input.subject, markdown: input.markdown, recipients: rcpt.list },
      now,
      input.confirmUncertain === true,
      SENDS_PER_DAY,
      warsawDayStart(now),
    );
    if (lock === "cap") return done("cap", { status: "cap" });
    if (lock === "busy") return done("busy", { status: "busy" });

    let info: { messageId?: string; accepted?: unknown; rejected?: unknown } | null;
    try {
      info = (await transport.sendMail({ from: cfg.config.from, to: rcpt.list, subject: mail.subject, text: mail.text, html: mail.html })) as typeof info;
    } catch (e) {
      if (isCertainlyUndelivered(e)) {
        try {
          finishSend(env, share.id, { status: "draft", reason: "send_failed" }, now);
        } catch (storeError) {
          logStore(storeError, deps);
        }
        logSend("failed", count, deps, e, smtpWord(e));
        return { status: "failed" };
      }
      // The mail may have left: a failed record of that is still `uncertain` for the owner (the row stays `sending`
      // and is settled to `uncertain` later), never `failed`.
      try {
        finishSend(env, share.id, { status: "uncertain" }, now);
      } catch (storeError) {
        // The stale-row settle records the state; the journal names the store error.
        logStore(storeError, deps);
      }
      logSend("uncertain", count, deps, e, smtpWord(e));
      return { status: "uncertain" };
    }
    // The server accepted the mail: a store error from here on must never read as „not sent” (the owner would retry).
    const messageId = typeof info?.messageId === "string" ? info.messageId : "";
    const isList = (v: unknown): v is string[] => Array.isArray(v) && v.every((a) => typeof a === "string");
    const rejected = isList(info?.rejected) ? info.rejected : [];
    const accepted = rejected.length > 0 && isList(info?.accepted) ? info.accepted : null;
    const partial = rejected.length > 0 && accepted !== null;
    try {
      finishSend(
        env,
        share.id,
        { status: "sent", messageId, html: mail.html, ...(partial ? { reason: "partial" as const, recipients: accepted } : {}) },
        now,
      );
    } catch (e) {
      logStore(e, deps);
      logSend("uncertain", count, deps);
      return { status: "uncertain" };
    }
    if (partial) {
      logSend("partial", count, deps, undefined, ` accepted=${accepted.length} rejected=${rejected.length}`);
      return { status: "partial", messageId, accepted: accepted.length, total: count, rejected };
    }
    return done("sent", { status: "sent", messageId });
  } catch (e) {
    logSend("failed", count, deps, e);
    return { status: "failed" };
  } finally {
    // Best effort: a close that throws never changes the answer.
    try {
      owned?.close?.();
    } catch {
      /* nothing to do */
    }
  }

  function done(outcome: string, r: SendResult): SendResult {
    logSend(outcome, count, deps);
    return r;
  }
}

/** Saves the editor's fields of a `draft` row. An empty recipients field is saved as none; an invalid one is refused. */
export function saveShareDraft(env: Env, input: DraftInput, deps: SendDeps = {}): { status: "saved" | "not_found" | "closed" | "invalid" | "error" } {
  const now = (deps.now ?? (() => new Date()))();
  try {
    const share = readShare(env, input.shareId);
    if (!share || share.itemId !== input.itemId) return { status: "not_found" };
    if (share.status !== "draft") return { status: "closed" };
    if (checkFields(input)) return { status: "invalid" };
    const rcpt = parseRecipients(input.recipientsText);
    if (!rcpt.ok && rcpt.reason !== "empty") return { status: "invalid" };
    const ok = saveDraft(env, share.id, { subject: input.subject, markdown: input.markdown, recipients: rcpt.ok ? rcpt.list : [] }, now);
    return { status: ok ? "saved" : "closed" };
  } catch (e) {
    // A store error is not a closed draft: the owner is told it was not saved, the journal carries its name and code.
    portalLog("share_db=error", { error: e }, deps.log);
    return { status: "error" };
  }
}

/** The mail's HTML for the preview pane; pure, no store. */
export function previewShare(input: { subject: string; markdown: string; language: "en" | "pl"; source: Source }): { html: string } | { status: "invalid" } {
  if (checkFields(input)) return { status: "invalid" };
  return { html: composeShareMail(input).html };
}
