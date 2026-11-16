const clockParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Warsaw",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** `07:30`: the Warsaw wall clock of a moment, or null for an invalid one. Client-safe (the engine's `formatWarsawTime` uses it). */
export function warsawClock(value: string | Date): string | null {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(clockParts.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.hour}:${p.minute}`;
}
