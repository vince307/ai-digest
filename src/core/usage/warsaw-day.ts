// Kept apart from `chat/guards.ts` (same rule) so the usage store imports no chat module and no import cycle can form.
const parts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function clock(at: Date) {
  const p = Object.fromEntries(parts.formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return { y: p.year, m: p.month, d: p.day, h: p.hour, min: p.minute, s: p.second };
}

/** The instant of the latest Warsaw midnight at or before `at` (DST-safe: the offset is read at that instant). */
export function warsawMidnight(at: Date): Date {
  const c = clock(at);
  const wall = Date.UTC(c.y, c.m - 1, c.d);
  let guess = wall;
  for (let i = 0; i < 2; i += 1) {
    const k = clock(new Date(guess));
    guess = wall - (Date.UTC(k.y, k.m - 1, k.d, k.h, k.min, k.s) - guess);
  }
  return new Date(guess);
}
