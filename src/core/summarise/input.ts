import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { SummaryInputRow } from "../db/summaries";
import { channelCacheFileSchema } from "../youtube/channel-cache";

export const PROMPT_PATH = fileURLToPath(new URL("../prompts/summarise.md", import.meta.url));

export const POST_PROMPT_PATH = fileURLToPath(new URL("../prompts/summarise-post.md", import.meta.url));

export interface TrimLimits {
  max: number;
  head: number;
  tail: number;
}
const DEFAULT_LIMITS: TrimLimits = { max: 60000, head: 45000, tail: 15000 };

/** Reads the prompt file; the hash covers the exact bytes (no trimming). */
export function loadPrompt(path: string): { text: string; sha256: string } {
  const bytes = readFileSync(path);
  return { text: bytes.toString("utf8"), sha256: createHash("sha256").update(bytes).digest("hex") };
}

/** channelId -> handle from the handle cache; a missing or corrupt file is an empty map. */
export function channelLabels(path: string): Map<string, string> {
  const map = new Map<string, string>();
  try {
    const entries = channelCacheFileSchema.parse(JSON.parse(readFileSync(path, "utf8")));
    for (const [handle, entry] of Object.entries(entries)) map.set(entry.channelId, handle);
  } catch {
    map.clear();
  }
  return map;
}

export function labelFor(map: Map<string, string>, channelId: string): string {
  return map.get(channelId) ?? channelId;
}

/** Keeps the beginning and the end of a long transcript, cutting on line boundaries where one exists. */
export function trimTranscript(
  text: string,
  limits: TrimLimits = DEFAULT_LIMITS,
): { text: string; trimmed: boolean } {
  if (text.length <= limits.max) return { text, trimmed: false };
  const headCut = text.lastIndexOf("\n", limits.head);
  const head = text.slice(0, headCut > 0 ? headCut : limits.head);
  const tailStart = text.length - limits.tail;
  const nl = text.indexOf("\n", tailStart);
  const tail = text.slice(nl >= 0 ? nl + 1 : tailStart);
  const dropped = text.length - head.length - tail.length;
  return { text: `${head}\n[… pominięto ${dropped} znaków transkryptu …]\n${tail}`, trimmed: true };
}

// Any spelling of the fence tag (case, inner whitespace, attributes) is neutralised, so the transcript cannot close the fence.
const neutralise = (s: string) => s.replace(/<\s*(\/?)\s*transcript\b[^>]*>/gi, "[$1transcript]");

export function buildUserMessage(input: SummaryInputRow & { channel: string }): {
  message: string;
  inputChars: number;
  trimmed: boolean;
} {
  const { text, trimmed } = trimTranscript(neutralise(input.text));
  const duration =
    input.durationSec === null
      ? "nieznany"
      : `${Math.floor(input.durationSec / 60)}:${String(input.durationSec % 60).padStart(2, "0")}`;
  const message = [
    `Tytuł: ${input.title}`,
    `Kanał: ${input.channel}`,
    `Data publikacji: ${input.publishedAt.slice(0, 10)}`,
    `URL: ${input.url}`,
    `Długość: ${duration}`,
    `Język transkryptu: ${input.language ?? "nieznany"}`,
    "",
    `<transcript>\n${text}\n</transcript>`,
  ].join("\n");
  return { message, inputChars: text.length, trimmed };
}

/** Hostname of a blog feed URL without a leading `www.`; the URL itself when it does not parse. */
export function blogLabel(feedUrl: string): string {
  try {
    return new URL(feedUrl).hostname.replace(/^www\./, "");
  } catch {
    return feedUrl;
  }
}

// Same neutralisation as for transcripts, for the `<post>` fence.
const neutralisePost = (s: string) => s.replace(/<\s*(\/?)\s*post\b[^>]*>/gi, "[$1post]");

/** Third-party text on one line; link text cannot break the Markdown link. */
export const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

export function buildPostMessage(input: SummaryInputRow & { complete: boolean }): {
  message: string;
  inputChars: number;
  trimmed: boolean;
} {
  const { text, trimmed } = trimTranscript(neutralisePost(input.text));
  const message = [
    `Tytuł: ${neutralisePost(oneLine(input.title))}`,
    `Blog: ${blogLabel(input.sourceId)}`,
    `Data publikacji: ${input.publishedAt.slice(0, 10)}`,
    `URL: ${neutralisePost(oneLine(input.url))}`,
    `Tekst: ${input.complete ? "pełny" : "tylko fragment"}`,
    "",
    `<post>\n${text}\n</post>`,
  ].join("\n");
  return { message, inputChars: text.length, trimmed };
}
