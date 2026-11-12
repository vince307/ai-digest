export type ProbeClass = "ok" | "blocked" | "no_captions" | "unavailable" | "error";

export interface ProbeResult {
  result: ProbeClass;
  ms: number;
  chars?: number;
  bytes?: number;
  detail?: string;
}

export interface ProbeVideo {
  id: string;
  lang: "pl" | "en";
}

/** Hides the userinfo of any URL (`scheme://user:pass@host`); no other change, no cap. */
export function scrubUserinfo(text: string): string {
  return text.replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1***@");
}

/** One line, no quotes or control characters, capped: safe inside `detail="..."`. */
export function sanitizeDetail(text: string, max = 200): string {
  const flat = scrubUserinfo(text)
    .replace(/"/g, "'").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}\u2026` : flat;
}

export type TranscriptStatus = "ok" | "no_captions" | "unavailable" | "age_restricted" | "blocked" | "error";

export interface TranscriptAttempt {
  status: TranscriptStatus;
  mechanism?: "primary" | "fallback";
  language?: string;
  trackKind?: "manual" | "asr";
  text?: string;
  chars?: number;
  detail?: string;
}

/** One mechanism's answer for the production chain; `language` is set whenever a track was picked. */
export type MechanismResult = TranscriptAttempt & { ms: number };

/** A YouTube video id; shared by the transcripts and summarise commands. */
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** A blog post id: `post-` and 16 hex digits; can never match `VIDEO_ID`. */
export const POST_ID = /^post-[0-9a-f]{16}$/;
