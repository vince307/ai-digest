import { isSingleAddress } from "./smtp";

/** Shared by `send`, the settings operations and the share mail: one parser for write and read. */
export const RECIPIENTS_MAX = 10;

/** The refusal words of `parseRecipients`; the portal's copy has one sentence per word (a test walks this list). */
export const RECIPIENTS_REFUSALS = ["empty", "invalid", "too_many"] as const;

export type RecipientsResult =
  | { ok: true; list: string[] }
  | { ok: false; reason: (typeof RECIPIENTS_REFUSALS)[number]; invalid?: string[] };

const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONTROL = /[\r\n\0]/;

/**
 * The owner's typed recipients: the field is one line, so a CR, LF or NUL anywhere in the raw text is refused before any
 * splitting (a header injection never reaches the address list). Lower-cased and de-duplicated.
 */
export function parseRecipients(text: string): RecipientsResult {
  if (typeof text !== "string" || CONTROL.test(text)) return { ok: false, reason: "invalid" };
  const seen = new Set<string>();
  const list: string[] = [];
  for (const part of text.split(/[,;\s]+/)) {
    const a = part.trim().toLowerCase();
    if (a !== "" && !seen.has(a)) {
      seen.add(a);
      list.push(a);
    }
  }
  if (list.length === 0) return { ok: false, reason: "empty" };
  const invalid = list.filter((a) => !(isSingleAddress(a) && ADDRESS.test(a)));
  if (invalid.length > 0) return { ok: false, reason: "invalid", invalid };
  if (list.length > RECIPIENTS_MAX) return { ok: false, reason: "too_many" };
  return { ok: true, list };
}

/** The stored form of a parsed list: comma-joined. */
export function formatRecipients(list: string[]): string {
  return list.join(",");
}
