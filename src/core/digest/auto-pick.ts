import type { DigestEntry } from "../db/digests";

function readable(e: DigestEntry): boolean {
  return (e.section === "summary" || e.section === "post") && e.summary?.ok === true;
}

function rank(e: DigestEntry): [number, number, number, string] {
  const s = e.summary?.ok === true ? e.summary.summary : null;
  return [s?.whats_new.length ?? 0, s?.highlights.length ?? 0, e.textComplete === false ? 0 : 1, e.publishedAt];
}

/** True when `a` ranks strictly better than `b`: more news, more highlights, complete text, newer, then id ascending. */
function better(a: DigestEntry, b: DigestEntry): boolean {
  const ra = rank(a);
  const rb = rank(b);
  for (let i = 0; i < 3; i++) if (ra[i] !== rb[i]) return (ra[i] as number) > (rb[i] as number);
  if (ra[3] !== rb[3]) return ra[3] > rb[3];
  return a.id < b.id;
}

/**
 * The single automatic pick of a week: when no readable video or post is "watch" or "skim", the best readable "skip"
 * entry by a deterministic key. Pure; an unreadable entry never blocks the pick and is never a candidate.
 */
export function autoPick(entries: DigestEntry[]): DigestEntry | null {
  const pool = entries.filter(readable);
  if (pool.some((e) => e.summary?.ok === true && e.summary.summary.verdict !== "skip")) return null;
  let best: DigestEntry | null = null;
  for (const e of pool) if (best === null || better(e, best)) best = e;
  return best;
}
