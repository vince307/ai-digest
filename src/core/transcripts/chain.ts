import { describeError } from "../fatal";
import { sanitizeDetail, type MechanismResult, type TranscriptAttempt, type TranscriptStatus } from "./types";

/**
 * ok > blocked > unavailable = age_restricted > no_captions > error. A block on either mechanism wins over a
 * terminal verdict of the other: yt-dlp words a session rate limit as "unavailable", and a video that is
 * retried is cheaper than one hidden forever (TR-1).
 */
const RANK: Record<TranscriptStatus, number> = {
  ok: 5,
  blocked: 4,
  unavailable: 3,
  age_restricted: 3,
  no_captions: 2,
  error: 1,
};

export interface ChainDeps {
  primary: (req: { id: string; audioLanguage: string | null }) => Promise<MechanismResult>;
  fallback: (req: { id: string; lang: string | null }) => Promise<MechanismResult>;
}

const HALF_MAX = 150;

/** Each half is capped on its own, so a long primary detail never cuts the fallback out. */
function describe(name: string, r: MechanismResult): string {
  return sanitizeDetail(`${name}: ${r.status}${r.detail ? ` ${r.detail}` : ""}`, HALF_MAX);
}

async function guarded(call: () => Promise<MechanismResult>): Promise<MechanismResult> {
  try {
    return await call();
  } catch (err) {
    return { status: "error", ms: 0, detail: sanitizeDetail(describeError(err)) };
  }
}

/** Primary first; the fallback runs whenever primary is not ok, and the two answers are merged. */
export async function runChain(
  video: { id: string; audioLanguage: string | null },
  deps: ChainDeps,
): Promise<TranscriptAttempt> {
  const primary = await guarded(() => deps.primary({ id: video.id, audioLanguage: video.audioLanguage }));
  if (primary.status === "ok") return strip(primary);
  const audioBase = video.audioLanguage ? video.audioLanguage.split("-")[0].toLowerCase() : null;
  const fallback = await guarded(() => deps.fallback({ id: video.id, lang: audioBase ?? primary.language ?? null }));
  const winner = RANK[fallback.status] > RANK[primary.status] ? fallback : primary;
  const other = winner === primary ? fallback : primary;
  const merged = strip(winner);
  const language = winner.language ?? other.language;
  return {
    ...merged,
    ...(language ? { language } : {}),
    detail: `${describe("primary", primary)}; ${describe("fallback", fallback)}`,
  };
}

function strip(r: MechanismResult): TranscriptAttempt {
  const rest: TranscriptAttempt & { ms?: number } = { ...r };
  delete rest.ms;
  return rest;
}
