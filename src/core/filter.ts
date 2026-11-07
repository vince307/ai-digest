export type Length = { seconds: number } | "unknown";

const DURATION = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/;

/** Parses an ISO 8601 duration (days and below) into seconds; null when unparseable. */
export function parseIsoDuration(value: string): number | null {
  const m = DURATION.exec(value);
  if (!m || m.slice(1).every((part) => part === undefined)) return null;
  // "PT" with a designator-less time part is invalid even though the regex allows it.
  if (value.endsWith("T")) return null;
  const [d, h, min, s] = m.slice(1).map((part) => Number(part ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

/** True when the video is strictly older than the limit. */
export function isTooOld(publishedAt: string, now: Date, maxAgeDays: number): boolean {
  const published = Date.parse(publishedAt);
  if (Number.isNaN(published)) throw new Error(`unparseable publish date: ${JSON.stringify(publishedAt)}`);
  return now.getTime() - published > maxAgeDays * 86_400_000;
}

/** A zero length counts as unknown (premieres and live streams report 0). */
export function decideByLength(
  length: Length,
  minDurationSec: number,
): "accepted" | "too_short" | "pending" {
  if (length === "unknown" || length.seconds === 0) return "pending";
  return length.seconds >= minDurationSec ? "accepted" : "too_short";
}
