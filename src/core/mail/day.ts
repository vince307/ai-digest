import { warsawDate } from "../digest/week";

/** The UTC instant of 00:00 Warsaw time on the Warsaw calendar day of `now` (the daily caps count from it). */
export function warsawDayStart(now: Date): Date {
  const day = warsawDate(now.toISOString());
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  for (const offsetHours of [1, 2]) {
    const t = Date.UTC(y, m - 1, d, -offsetHours);
    if (warsawDate(new Date(t).toISOString()) === day && warsawDate(new Date(t - 1).toISOString()) !== day) return new Date(t);
  }
  return new Date(Date.UTC(y, m - 1, d));
}
