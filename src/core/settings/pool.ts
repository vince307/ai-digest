import { readPoolRows } from "../db/settings";

type Env = Record<string, string | undefined>;

export const POOL_DEFAULTS = { thread: 200_000, day: 1_000_000 } as const;
export const POOL_BOUNDS = { thread: { min: 10_000, max: 5_000_000 }, day: { min: 50_000, max: 50_000_000 } } as const;

export interface PoolSizes {
  thread: number;
  day: number;
  source: "data" | "default";
}

const stored = (value: string | undefined, bounds: { min: number; max: number }): number | null => {
  const n = value === undefined ? NaN : Number(value);
  return Number.isInteger(n) && n >= bounds.min && n <= bounds.max ? n : null;
};

/**
 * The pool sizes: stored rows, else the defaults. A newer or unreadable `settings.db` throws (the guards refuse
 * `unavailable`: a pool that cannot be read never runs unpooled); an absent file is the defaults.
 */
export function readPoolSizes(env: Env): PoolSizes {
  const rows = readPoolRows(env);
  const thread = stored(rows.thread, POOL_BOUNDS.thread);
  const day = stored(rows.day, POOL_BOUNDS.day);
  return { thread: thread ?? POOL_DEFAULTS.thread, day: day ?? POOL_DEFAULTS.day, source: thread === null && day === null ? "default" : "data" };
}
