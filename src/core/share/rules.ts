import { isSingleAddress } from "../mail/smtp";

/** Product values (proposals, Phase 4 [human] row): caps on one send and on the Warsaw day, and field lengths. */
export const RECIPIENTS_MAX = 10;
export const SENDS_PER_DAY = 10;
export const SUBJECT_MAX = 200;
export const MARKDOWN_MAX = 32_000;

export type RecipientsResult =
  | { ok: true; list: string[] }
  | { ok: false; reason: "empty" | "invalid" | "too_many"; invalid?: string[] };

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

/** A non-empty single-line subject within the cap. */
export function checkSubject(s: string): boolean {
  return typeof s === "string" && s.trim() !== "" && s.length <= SUBJECT_MAX && !CONTROL.test(s);
}

/** A non-empty body within the cap. */
export function checkMarkdown(s: string): boolean {
  return typeof s === "string" && s.trim() !== "" && s.length <= MARKDOWN_MAX;
}
