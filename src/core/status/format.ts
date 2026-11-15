const TZ = "Europe/Warsaw";
const MONTHS = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
const FALLBACK = "—";
const invalid = (value: string | Date): boolean => Number.isNaN(new Date(value).getTime());
const parts = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  day: "numeric",
  month: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** `8 lis, 07:02`: day, short Polish month and time, in Europe/Warsaw. */
export function formatWarsaw(value: string | Date): string {
  if (invalid(value)) return FALLBACK;
  const p = Object.fromEntries(parts.formatToParts(new Date(value)).map((x) => [x.type, x.value]));
  return `${Number(p.day)} ${MONTHS[Number(p.month) - 1]}, ${p.hour}:${p.minute}`;
}

const longDay = new Intl.DateTimeFormat("pl-PL", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });

/** `Piątek, 20 listopada`: weekday, day and full Polish month in Europe/Warsaw, first letter capitalised. */
export function formatWarsawDay(value: string | Date): string {
  if (invalid(value)) return FALLBACK;
  const text = longDay.format(new Date(value));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const DAYS: Record<string, string> = { Mon: "pn", Tue: "wt", Wed: "śr", Thu: "cz", Fri: "pt", Sat: "sb", Sun: "nd" };
const shortDayParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  weekday: "short",
  day: "numeric",
  month: "numeric",
});

/** `pt, 20 lis`: short Polish weekday, day and short month at the Warsaw date (the dashboard tile). */
export function formatWarsawShortDay(value: string | Date): string {
  if (invalid(value)) return FALLBACK;
  const p = Object.fromEntries(shortDayParts.formatToParts(new Date(value)).map((x) => [x.type, x.value]));
  return `${DAYS[p.weekday]}, ${Number(p.day)} ${MONTHS[Number(p.month) - 1]}`;
}

const dateParts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "numeric", year: "numeric" });

/** `8 lis 2026`: the Warsaw calendar day of a moment, short Polish month. */
export function formatWarsawDate(value: string | Date): string {
  if (invalid(value)) return FALLBACK;
  const p = Object.fromEntries(dateParts.formatToParts(new Date(value)).map((x) => [x.type, x.value]));
  return `${Number(p.day)} ${MONTHS[Number(p.month) - 1]} ${p.year}`;
}

/** `12:34` or `1:02:03` for a duration in seconds. */
export function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** „Tydzień 45 · 2026” for an ISO week label (`2026-W45`); the label itself when it has another shape. */
export function formatWeekLabel(week: string): string {
  const m = /^(\d{4})-W(\d{2})$/.exec(week);
  return m ? `Tydzień ${Number(m[2])} · ${m[1]}` : week;
}

const clockParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** `07:30`: the Warsaw wall clock of a moment (the end of a chat pause). */
export function formatWarsawTime(value: string | Date): string {
  if (invalid(value)) return FALLBACK;
  const p = Object.fromEntries(clockParts.formatToParts(new Date(value)).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute}`;
}
