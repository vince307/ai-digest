export { parseRecipients, RECIPIENTS_MAX, type RecipientsResult } from "../mail/recipients";

/** Product values (proposals, Phase 4 [human] row): caps on one send and on the Warsaw day, and field lengths. */
export const SENDS_PER_DAY = 10;
export const SUBJECT_MAX = 200;
export const MARKDOWN_MAX = 32_000;

const CONTROL = /[\r\n\0]/;

/** A non-empty single-line subject within the cap. */
export function checkSubject(s: string): boolean {
  return typeof s === "string" && s.trim() !== "" && s.length <= SUBJECT_MAX && !CONTROL.test(s);
}

/** A non-empty body within the cap. */
export function checkMarkdown(s: string): boolean {
  return typeof s === "string" && s.trim() !== "" && s.length <= MARKDOWN_MAX;
}
