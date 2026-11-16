import type { Message, Turn } from "../db/chat";
import type { ShareLanguage } from "../db/share";
import type { ItemDetail } from "../status/items";
import { fenceSafe, HISTORY_MAX_CHARS, itemContextParts } from "./context";

/** The thread has no complete answer to base a note on; the caller refuses the generation. */
export class ShareContextError extends Error {
  readonly code = "NO_ANSWER";
  constructor(message = "thread has no complete answer") {
    super(message);
    this.name = "ShareContextError";
  }
}

export const SHARE_SUBJECT_MAX = 200;
const ANSWER_FENCE = /<\s*(\/?)\s*odpowiedz\b[^>]*>/gi;

/** The newest `complete` answer of each question; a stopped, paused, interrupted or failed answer never counts. */
export function completeAnswers(turns: Turn[]): string[] {
  const out: string[] = [];
  for (const t of turns) {
    const answer = [...t.versions].reverse().find((v: Message) => v.status === "complete");
    if (answer) out.push(answer.content);
  }
  return out;
}

/** The newest answers that fit the history cap, oldest dropped first, in their original order. */
function capAnswers(answers: string[]): string[] {
  const kept: string[] = [];
  let chars = 0;
  for (const a of [...answers].reverse()) {
    if (chars + a.length > HISTORY_MAX_CHARS) break;
    chars += a.length;
    kept.push(a);
  }
  return kept.reverse();
}

export function buildShareInput(
  item: ItemDetail,
  answers: string[],
  language: ShareLanguage,
  prompt: { text: string },
): { systemPrompt: string; prompt: string } {
  if (answers.length === 0) throw new ShareContextError();
  const parts = itemContextParts(item);
  parts.push("", "Wybrane odpowiedzi z rozmowy (dane):");
  for (const a of capAnswers(answers)) parts.push(`<odpowiedz>\n${fenceSafe(a).replace(ANSWER_FENCE, "[$1odpowiedz]")}\n</odpowiedz>`);
  parts.push("", `Zadanie: podsumowanie dla zespołu (${language})`);
  return { systemPrompt: prompt.text, prompt: parts.join("\n") };
}

const oneLine = (s: string): string => s.replace(/[\r\n]+/g, " ").trim();

/** `Subject:` / `Temat:` first line is the subject, the rest the Markdown; else the item title and the whole text. */
export function parseShareReply(text: string, fallbackTitle: string): { subject: string; markdown: string } {
  const body = text.replace(/^\s*\n/, "").trim();
  const [first = "", ...rest] = body.split(/\r?\n/);
  const m = /^(?:Subject|Temat):[ \t]*(.+)$/i.exec(first.trim());
  if (m) return { subject: oneLine(m[1]).slice(0, SHARE_SUBJECT_MAX), markdown: rest.join("\n").trim() };
  return { subject: oneLine(fallbackTitle).slice(0, SHARE_SUBJECT_MAX), markdown: body };
}
