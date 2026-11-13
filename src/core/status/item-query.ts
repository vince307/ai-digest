import type { ItemVerdict } from "./verdict";

export const PAGE_SIZE = 50;
export const MAX_QUERY = 200;
export const TAG_OPTIONS = 20;
const MAX_FIELD = 300;
const MAX_PAGE = 100_000;

/** The URL contract of `/items`: every filter and the page, already validated. */
export interface ItemQuery {
  q: string;
  source: string | null;
  verdict: ItemVerdict | null;
  /** `YYYY-Www` or `none` (not yet in a digest). */
  week: string | null;
  tag: string | null;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);
const VERDICT_VALUES = new Set(["watch", "skim", "skip", "none"]);
const WEEK = /^\d{4}-W\d{2}$/;

function field(v: string | string[] | undefined): string | null {
  const s = first(v)?.trim();
  return s && s.length <= MAX_FIELD ? s : null;
}

/** Reads the query string; unknown keys and invalid values are ignored. Never throws. */
export function parseItemQuery(sp: Params): ItemQuery {
  const verdict = first(sp.verdict);
  const week = first(sp.week);
  const page = Number(first(sp.page));
  return {
    q: (first(sp.q) ?? "").trim().slice(0, MAX_QUERY).trim(),
    source: field(sp.source),
    verdict: verdict !== undefined && VERDICT_VALUES.has(verdict) ? (verdict as ItemVerdict) : null,
    week: week !== undefined && (week === "none" || WEEK.test(week)) ? week : null,
    tag: field(sp.tag),
    page: Number.isInteger(page) && page >= 1 ? Math.min(page, MAX_PAGE) : 1,
  };
}

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** The item id of a route param (percent-encoded as Next hands it over), or null for anything that is not an id. */
export function itemIdFromParam(raw: string): string | null {
  let id: string;
  try {
    id = decodeURIComponent(raw);
  } catch {
    return null;
  }
  return ID.test(id) ? id : null;
}

/** „1 materiał”, „2 materiały”, „5 materiałów”, „12 materiałów”, „22 materiały”. */
export function countMaterials(n: number): string {
  const last = n % 10;
  const teen = n % 100 >= 12 && n % 100 <= 14;
  const word = n === 1 ? "materiał" : last >= 2 && last <= 4 && !teen ? "materiały" : "materiałów";
  return `${n} ${word}`;
}
