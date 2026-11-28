// Client-safe formatting of the usage figures (tokens and the API-price estimate in USD); no engine import.

const NBSP = " ";

/** `1 234 567` with no-break spaces: the same text on the server and in the browser (no locale data involved). */
export function formatTokens(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** `~0,42 USD` (Polish decimal comma); the estimate has at most two decimals, or four below one cent. */
export function formatUsd(x: number): string {
  const digits = x > 0 && x < 0.01 ? 4 : 2;
  return `~${x.toFixed(digits).replace(".", ",")}${NBSP}USD`;
}

/** A group is unknown when it has calls and every one of them was unmeasured: never shown as 0. */
export function isUnknown(g: { calls: number; unmeasured: number }): boolean {
  return g.calls > 0 && g.unmeasured === g.calls;
}

/** The token count of a group, or the dash for an unknown one. */
export function tokensOrDash(g: { tokens: number; calls: number; unmeasured: number }): string {
  return isUnknown(g) ? "—" : formatTokens(g.tokens);
}

/** The USD estimate of a group, or the dash for an unknown one. */
export function usdOrDash(g: { costUsd: number; calls: number; unmeasured: number }): string {
  return isUnknown(g) ? "—" : formatUsd(g.costUsd);
}

/** Polish count form: `one` for 1, `few` for 2–4 (not 12–14) at the end, `many` otherwise (0, 5–21, 25…). */
export function plPlural(n: number, one: string, few: string, many: string): string {
  if (n === 1) return one;
  const last = n % 10;
  const teen = n % 100 >= 12 && n % 100 <= 14;
  return last >= 2 && last <= 4 && !teen ? few : many;
}

/** „1 wywołanie”, „3 wywołania”, „5 wywołań”. */
export const countCalls = (n: number): string => `${n} ${plPlural(n, "wywołanie", "wywołania", "wywołań")}`;

/** `23 %` from a 0-1 utilization (rounded), or the dash for an unknown one. */
export function formatPercent(utilization: number | null): string {
  return utilization === null ? "—" : `${Math.round(utilization * 100)}${NBSP}%`;
}

/** `12 min`, `3 h`, `2 dni`: a coarse age of a reading; under a minute is `<1 min`. */
export function formatAge(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60_000);
  if (min < 1) return "<1 min";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h`;
  const d = Math.floor(h / 24);
  return `${d} ${plPlural(d, "dzień", "dni", "dni")}`;
}
