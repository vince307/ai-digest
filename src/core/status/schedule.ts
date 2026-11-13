/** Mirrors `deploy/systemd/ai-digest-{daily,friday}.timer` (first `OnCalendar`); `schedule.test.ts` keeps them equal. */
export const SCHEDULE = { dailyAt: "05:00", fridayAt: "06:00", tz: "Europe/Warsaw" } as const;

const dayParts = new Intl.DateTimeFormat("en-CA", { timeZone: SCHEDULE.tz, year: "numeric", month: "2-digit", day: "2-digit" });
const offsetParts = new Intl.DateTimeFormat("en-US", {
  timeZone: SCHEDULE.tz,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** The instant at which the Warsaw wall clock shows y-m-d h:m (DST-safe: the offset is read at that instant). */
function warsawInstant(y: number, m: number, d: number, h: number, min: number): Date {
  const wall = Date.UTC(y, m - 1, d, h, min);
  let guess = wall;
  for (let i = 0; i < 2; i++) {
    const p = Object.fromEntries(offsetParts.formatToParts(new Date(guess)).map((x) => [x.type, Number(x.value)]));
    const shown = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
    guess = wall - (shown - guess);
  }
  return new Date(guess);
}

/** The next Friday digest run strictly after `now` (Friday `SCHEDULE.fridayAt` Warsaw time). */
export function nextDigestAt(now: Date): Date {
  const [y, m, d] = dayParts.format(now).split("-").map(Number) as [number, number, number];
  const [h, min] = SCHEDULE.fridayAt.split(":").map(Number) as [number, number];
  for (let i = 0; i <= 7; i++) {
    const day = new Date(Date.UTC(y, m - 1, d + i, 12));
    if (day.getUTCDay() !== 5) continue;
    const at = warsawInstant(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), h, min);
    if (at.getTime() > now.getTime()) return at;
  }
  throw new Error("no Friday in the next eight days");
}
