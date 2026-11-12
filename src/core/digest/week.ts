export const DIGEST_TZ = "Europe/Warsaw";

const dayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: DIGEST_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const rangeFmt = new Intl.DateTimeFormat("pl-PL", {
  timeZone: DIGEST_TZ,
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Warsaw calendar date (YYYY-MM-DD) of an ISO timestamp. */
export function warsawDate(iso: string): string {
  return dayFmt.format(new Date(iso));
}

/** ISO 8601 week-year and week of the Warsaw calendar date of `now`. */
export function isoWeek(now: Date): { year: number; week: number; label: string } {
  const [y, m, d] = warsawDate(now.toISOString()).split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  // The ISO week belongs to the year of its Thursday.
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7));
  const year = date.getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1);
  const week = Math.ceil(((date.getTime() - jan1) / 86_400_000 + 1) / 7);
  return { year, week, label: `${year}-W${String(week).padStart(2, "0")}` };
}

/** Polish date range of Warsaw dates (YYYY-MM-DD); an empty list prints the fallback date alone. */
export function polishRange(isoDates: string[], fallback: Date): string {
  if (isoDates.length === 0) return rangeFmt.format(fallback);
  const sorted = [...isoDates].sort();
  // Noon UTC stays on the same calendar day in Warsaw in every season.
  const at = (s: string) => new Date(`${s}T12:00:00Z`);
  // ICU pads the en dash with thin or no-break spaces; the digest header uses plain ones.
  return rangeFmt.formatRange(at(sorted[0]!), at(sorted[sorted.length - 1]!)).replace(/\s+–\s+/, " – ");
}

/** Polish date range (Monday to Sunday) of the ISO week holding the Warsaw date of `now`. */
export function isoWeekRange(now: Date): string {
  const [y, m, d] = warsawDate(now.toISOString()).split("-").map(Number) as [number, number, number];
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay() || 7;
  const day = (offset: number) => new Date(Date.UTC(y, m - 1, d - dow + offset, 12)).toISOString().slice(0, 10);
  return polishRange([day(1), day(7)], now);
}

/** The ISO week before the one containing `now` (Warsaw calendar date minus 7 days, never a 168 h shift across DST). */
export function previousIsoWeek(now: Date): { year: number; week: number; label: string } {
  const [y, m, d] = warsawDate(now.toISOString()).split("-").map(Number) as [number, number, number];
  // Noon UTC of the date a week earlier stays on that calendar day in Warsaw in every season.
  return isoWeek(new Date(Date.UTC(y, m - 1, d - 7, 12)));
}
