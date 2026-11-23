import { isBusyFault, readRecipientsRow, settingsDbPath } from "../db/settings";
import { parseRecipients } from "../mail/recipients";
import { isSingleAddress } from "../mail/smtp";

type Env = Record<string, string | undefined>;

export interface EffectiveRecipients {
  list: string[];
  source: "data" | "env" | "none";
  store: "ok" | "absent" | "too_new" | "unreadable" | "invalid" | "no_root";
  /** The thrown object of a `too_new|unreadable` store, for the line's ` | Name CODE` tail; never a message. */
  fault?: unknown;
}

const BUSY_RETRIES = 2;

function fallback(env: Env, store: EffectiveRecipients["store"], fault?: unknown): EffectiveRecipients {
  const to = env.MAIL_TO?.trim() ?? "";
  const extra = fault === undefined ? {} : { fault };
  if (to !== "" && isSingleAddress(to)) return { list: [to], source: "env", store, ...extra };
  return { list: [], source: "none", store, ...extra };
}

/**
 * The one engine read of the digest's destination (FR-014), per `send` run. Any store fault gives the `MAIL_TO`
 * fallback with a store word; it never throws and never creates the file. The caller passes
 * `{ AI_DIGEST_ROOT, MAIL_TO }`; a missing root is `no_root`, never `absent` (it must not read as „nothing stored”).
 */
export function effectiveRecipients(env: Env, deps: { read?: (env: Env) => string | undefined } = {}): EffectiveRecipients {
  if (settingsDbPath(env) === null) return fallback(env, "no_root");
  const read = deps.read ?? readRecipientsRow;
  let stored: string | undefined;
  for (let attempt = 0; ; attempt++) {
    try {
      stored = read(env);
      break;
    } catch (e) {
      if (isBusyFault(e) && attempt < BUSY_RETRIES) continue;
      return fallback(env, (e as { code?: unknown } | null)?.code === "DB_TOO_NEW" ? "too_new" : "unreadable", e);
    }
  }
  if (stored === undefined) return fallback(env, "absent");
  const parsed = parseRecipients(stored);
  if (!parsed.ok) return fallback(env, "invalid");
  return { list: parsed.list, source: "data", store: "ok" };
}
