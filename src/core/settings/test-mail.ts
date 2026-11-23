import { claimTestMailSlot, isBusyFault } from "../db/settings";
import { warsawDate } from "../digest/week";
import { composeTestMail } from "../mail/test-mail";
import { createTransport, isCertainlyUndelivered, readTransportConfig, smtpCode, type MailTransport } from "../mail/smtp";
import { effectiveRecipients } from "./recipients";

/** The portal's cap on test mails per Warsaw day (the cap bounds abuse, so a failed send counts too); the CLI is exempt. */
export const TEST_MAILS_PER_DAY = 5;

type Env = Record<string, string | undefined>;
/** Every word a test-mail result reaches the owner's screen as (`result`, or the `reason` of a refusal); a test walks this list. */
export const TEST_MAIL_CODES = ["sent", "partial", "failed", "uncertain", "cap", "busy", "no_list", "smtp_config", "store"] as const;
type Base =
  | { result: "sent" }
  | { result: "partial"; accepted: number; rejected: string[] }
  | { result: "failed" | "uncertain"; smtp?: string; fault?: unknown }
  | { result: "refused"; reason: "store"; fault?: unknown }
  | { result: "refused"; reason: "smtp_config"; missing: string[] }
  | { result: "refused"; reason: "no_list" }
  | { result: "cap" }
  | { result: "busy" };
/** `store`/`storeFault` are set only when the CLI continued past a store fault (the portal refuses instead). */
export type TestMailResult = Base & { count: number; source: "data" | "env" | "none"; store?: string; storeFault?: unknown };

export interface TestMailDeps {
  transport?: MailTransport;
  now?: () => Date;
}

// Process-local in-flight guard (the `active-turn.ts` idea): a second call answers busy without claiming the cap.
let inFlight = false;

/**
 * FR-015: the portal action and the CLI both run this. Order: effective list (a store fault refuses; with
 * `fallback: "none"` only the stored list counts, so `MAIL_TO` never leaks into the portal), SMTP configuration, the
 * in-flight guard, the cap claim, then one mail to the whole list. A refusal never consumes the cap. The refused
 * addresses of a partial send are returned for the owner's screen only; nothing here logs.
 */
export async function sendTestMail(
  env: Env,
  opts: { fallback: "env" | "none"; source: "portal" | "cli" },
  deps: TestMailDeps = {},
): Promise<TestMailResult> {
  const now = (deps.now ?? (() => new Date()))();
  const eff = effectiveRecipients(opts.fallback === "none" ? { ...env, MAIL_TO: undefined } : env);
  const list = eff.source === "none" ? [] : eff.list;
  const storeFault = eff.store !== "ok" && eff.store !== "absent";
  // The CLI twin proves the path `send` takes: a broken store falls back to MAIL_TO and says so.
  const cliFallback = storeFault && opts.source === "cli";
  const base = {
    count: list.length,
    source: eff.source,
    ...(cliFallback ? { store: eff.store, ...(eff.fault === undefined ? {} : { storeFault: eff.fault }) } : {}),
  };
  if (storeFault && !cliFallback) return { result: "refused", reason: "store", ...(eff.fault === undefined ? {} : { fault: eff.fault }), ...base };
  if (list.length === 0) return { result: "refused", reason: "no_list", ...base };
  const cfg = readTransportConfig(env);
  if (!cfg.ok) return { result: "refused", reason: "smtp_config", missing: cfg.problems, ...base };

  if (inFlight) return { result: "busy", ...base };
  inFlight = true;
  let owned: MailTransport | undefined;
  try {
    // The cap bounds the portal's button; the CLI is the maintainer's own entry and must not create `settings.db`.
    if (opts.source === "portal") {
      try {
        if (claimTestMailSlot(env, warsawDate(now.toISOString()), TEST_MAILS_PER_DAY, now) === "cap") return { result: "cap", ...base };
      } catch (e) {
        return isBusyFault(e) ? { result: "busy", ...base } : { result: "refused", reason: "store", fault: e, ...base };
      }
    }
    const mail = composeTestMail(opts.source);
    let info: { accepted?: unknown; rejected?: unknown } | null;
    try {
      const transport = deps.transport ?? (owned = createTransport(cfg.config));
      info = (await transport.sendMail({ from: cfg.config.from, to: list, subject: mail.subject, text: mail.text, html: mail.html })) as typeof info;
    } catch (e) {
      const code = smtpCode(e);
      return { result: isCertainlyUndelivered(e) ? "failed" : "uncertain", ...(code === undefined ? {} : { smtp: String(code) }), fault: e, ...base };
    }
    const rejected = Array.isArray(info?.rejected) && info.rejected.every((a) => typeof a === "string") ? (info.rejected as string[]) : [];
    if (rejected.length > 0) return { result: "partial", accepted: list.length - rejected.length, rejected, ...base };
    return { result: "sent", ...base };
  } finally {
    inFlight = false;
    try {
      owned?.close?.();
    } catch {
      /* nothing to do */
    }
  }
}
