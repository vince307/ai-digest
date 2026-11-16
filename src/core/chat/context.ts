import type { Message, Turn } from "../db/chat";
import type { ItemDetail } from "../status/items";
import { neutralise, neutralisePost, oneLine, trimTranscript, TRIM_LIMITS } from "../summarise/input";

export interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

/** The item has no usable context (not ready, or no summary or text); the caller refuses the turn. */
export class ChatContextError extends Error {
  readonly code = "NO_CONTEXT";
  constructor(message = "item has no usable context") {
    super(message);
    this.name = "ChatContextError";
  }
}

export const HISTORY_MAX_MESSAGES = 20;
export const HISTORY_MAX_CHARS = 40_000;

const USABLE = new Set<Message["status"]>(["complete", "stopped"]);

/** User messages with the newest complete or stopped answer of each; a turn with no such answer is left out. */
export function historyFromTurns(turns: Turn[]): HistoryMessage[] {
  const out: HistoryMessage[] = [];
  for (const t of turns) {
    const answer = [...t.versions].reverse().find((v) => USABLE.has(v.status));
    if (!answer) continue;
    out.push({ role: "user", content: t.user.content }, { role: "assistant", content: answer.content });
  }
  return out;
}

/** The newest messages that fit both caps; the oldest are dropped first. */
function capHistory(history: HistoryMessage[]): HistoryMessage[] {
  const kept: HistoryMessage[] = [];
  let chars = 0;
  for (const m of history.slice(-HISTORY_MAX_MESSAGES).reverse()) {
    if (chars + m.content.length > HISTORY_MAX_CHARS) break;
    chars += m.content.length;
    kept.push(m);
  }
  return kept.reverse();
}

export const fenceSafe = (s: string) => neutralisePost(neutralise(s));

/** The item part shared by the chat and the share input: header lines, the summary and the fenced text. */
export function itemContextParts(item: ItemDetail): string[] {
  if (item.state !== "ready" || !item.summary || !item.text) throw new ChatContextError();
  const { summary, text } = item;
  const tag = item.text.kind === "post" ? "post" : "transcript";
  const body = trimTranscript(tag === "post" ? neutralisePost(text.text) : neutralise(text.text), TRIM_LIMITS).text;
  return [
    `Tytuł: ${fenceSafe(oneLine(item.title))}`,
    `Źródło: ${fenceSafe(oneLine(item.source))}`,
    `Rodzaj: ${item.kind === "video" ? "film" : "wpis"}`,
    `Data publikacji: ${item.publishedAt.slice(0, 10)}`,
    "",
    "Streszczenie (z digestu):",
    `TL;DR: ${fenceSafe(summary.tldr)}`,
    `Dla kogo: ${fenceSafe(summary.for_whom)}`,
    ...(summary.whats_new.length > 0 ? ["Nowe:", ...summary.whats_new.map((w) => `- ${fenceSafe(w)}`)] : []),
    "",
    ...(tag === "post" && !text.complete ? ["Tekst: tylko fragment wpisu", ""] : []),
    `<${tag}>\n${body}\n</${tag}>`,
  ];
}

export function buildChatInput(
  item: ItemDetail,
  history: HistoryMessage[],
  question: string,
  prompt: { text: string },
): { systemPrompt: string; prompt: string } {
  const parts = itemContextParts(item);
  const past = capHistory(history);
  if (past.length > 0) {
    parts.push("", "Dotychczasowa rozmowa:");
    for (const m of past) parts.push(`${m.role === "user" ? "Ty" : "Claude"}: ${fenceSafe(m.content)}`);
  }
  parts.push("", `Pytanie: ${fenceSafe(question)}`);
  return { systemPrompt: prompt.text, prompt: parts.join("\n") };
}
