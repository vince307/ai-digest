import { describeError } from "../fatal";
import { sanitizeDetail, type MechanismResult, type TranscriptAttempt, type TranscriptStatus } from "./types";

/** ok > unavailable = age_restricted > blocked > no_captions > error. */
const RANK: Record<TranscriptStatus, number> = {
  ok: 5,
  unavailable: 4,
  age_restricted: 4,
  blocked: 3,
  no_captions: 2,
  error: 1,
};

export interface ChainDeps {
  primary: (req: { id: string; audioLanguage: string | null }) => Promise<MechanismResult>;
  fallback: (req: { id: string; lang: string | null }) => Promise<MechanismResult>;
}

function describe(name: string, r: MechanismResult): string {
  return `${name}: ${r.status}${r.detail ? ` ${r.detail}` : ""}`;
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
    detail: sanitizeDetail(`${describe("primary", primary)}; ${describe("fallback", fallback)}`),
  };
}

function strip(r: MechanismResult): TranscriptAttempt {
  const rest: TranscriptAttempt & { ms?: number } = { ...r };
  delete rest.ms;
  return rest;
}
