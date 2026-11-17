import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { countTurnsSince, readPause } from "../db/chat";
import { countPreviewsSince } from "../db/settings";
import { readPoolSizes } from "../settings/pool";
import { sumThreadTokens, sumTokensSince } from "../db/usage";
import { countGenerationsSince } from "../db/share";
import { portalLog, type LogDeps } from "../portal/log";
import { engineRoot } from "../status/engine-root";
import type { ItemDetail } from "../status/items";
import { resolveClaudeExecutable } from "./claude-bin";
import { fakeAccepted } from "./query-source";

export { resolveClaudeExecutable };
export { TURN_MAX_MS } from "../db/chat";

export const CHAT_DAILY_TURNS = 30;
const TZ = "Europe/Warsaw";
const MIN = 60_000;
const HOUR = 3_600_000;

/**
 * Quiet windows, Warsaw time (minutes of the day, end exclusive): the backup (03:30), the daily run (05:00), the
 * Friday runs (06:00 and 07:30) and the Friday check (09:15), each with a margin. Mirrors `deploy/systemd/*.timer`.
 */
export const QUIET_WINDOWS: { from: number; to: number; friday?: boolean }[] = [
  { from: 3 * 60 + 20, to: 3 * 60 + 50 },
  { from: 4 * 60 + 50, to: 6 * 60 },
  { from: 5 * 60 + 50, to: 8 * 60 + 30, friday: true },
  { from: 9 * 60 + 5, to: 9 * 60 + 30, friday: true },
];

/** A marker older than its mode's `TimeoutStartSec` plus the lock wait is a leftover and ignored. */
const STALE_AGE_MS: Record<string, number> = {
  daily: 3 * HOUR + 30 * MIN,
  friday: 3 * HOUR + 20 * MIN,
  backup: 30 * MIN,
  check: 15 * MIN,
};
const UNKNOWN_STALE_AGE_MS = 4 * HOUR;

type Env = Record<string, string | undefined>;
export type Refusal = "disabled" | "no_context" | "run_active" | "window" | "paused" | "budget" | "pool_day" | "pool_thread";
export type DisabledReason = "api_key" | "no_token" | "no_binary";
export type Availability = { state: "ok" } | { state: Exclude<Refusal, "disabled">; until?: Date } | { state: "disabled"; reason: DisabledReason; until?: undefined };
export interface GuardDeps {
  /** The resolved CLI binary (null: missing). Defaults to `resolveClaudeExecutable()`. */
  claudeExecutable?: string | null;
  /** An accepted E2E fake `query`: counts as a token, needs no binary, skips the quiet windows. */
  fake?: boolean;
  log?: LogDeps;
}

const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hourCycle: "h23",
  weekday: "short",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function warsawClock(at: Date) {
  const p = Object.fromEntries(parts.formatToParts(at).map((x) => [x.type, x.value]));
  return {
    weekday: p.weekday as string,
    minutes: Number(p.hour) * 60 + Number(p.minute),
    seconds: Number(p.second),
    y: Number(p.year),
    m: Number(p.month),
    d: Number(p.day),
    h: Number(p.hour),
    min: Number(p.minute),
  };
}

/** The instant of the latest Warsaw midnight at or before `at` (DST-safe: the offset is read at that instant). */
export function warsawMidnight(at: Date): Date {
  const c = warsawClock(at);
  const wall = Date.UTC(c.y, c.m - 1, c.d);
  let guess = wall;
  for (let i = 0; i < 2; i += 1) {
    const k = warsawClock(new Date(guess));
    guess = wall - (Date.UTC(k.y, k.m - 1, k.d, k.h, k.min, k.seconds) - guess);
  }
  return new Date(guess);
}

function quietWindowEnd(at: Date): Date | null {
  const c = warsawClock(at);
  const friday = c.weekday === "Fri";
  let end: number | null = null;
  for (const w of QUIET_WINDOWS) {
    if (w.friday && !friday) continue;
    if (c.minutes >= w.from && c.minutes < w.to) end = Math.max(end ?? 0, w.to);
  }
  if (end === null) return null;
  return new Date(at.getTime() + ((end - c.minutes) * 60 - c.seconds) * 1000);
}

/** The wrapper's marker `<engine root>/data/run-active` (`mode=<m> started=<epoch>`), unless absent or stale. */
export function runActiveMarker(env: Env, now: Date, log?: LogDeps): { mode: string } | null {
  const root = engineRoot(env);
  if (root === null) return null;
  const path = join(root, "data", "run-active");
  if (!existsSync(path)) return null;
  let body = "";
  let mtime = now.getTime();
  try {
    body = readFileSync(path, "utf8");
    mtime = statSync(path).mtimeMs;
  } catch {
    return null;
  }
  const m = /^mode=([a-z0-9-]{1,40}) started=(\d{1,12})\s*$/.exec(body);
  const mode = m?.[1] ?? "unknown";
  const startedMs = m ? Number(m[2]) * 1000 : mtime;
  const maxAge = STALE_AGE_MS[mode] ?? UNKNOWN_STALE_AGE_MS;
  if (now.getTime() - startedMs > maxAge) {
    portalLog(`run_active=stale mode=${mode}`, {}, log);
    return null;
  }
  return { mode };
}

type Config = { state: "disabled"; reason: DisabledReason; until?: undefined } | null;

/** The configuration refusals, shared by chat and the preview: API key, no token, no binary. */
function configRefusal(env: Env, deps: GuardDeps): Config {
  const fake = deps.fake === true;
  const binary = deps.claudeExecutable === undefined ? resolveClaudeExecutable() : deps.claudeExecutable;
  const hasToken = Boolean(env.CLAUDE_CODE_OAUTH_TOKEN?.trim());
  if (env.ANTHROPIC_API_KEY !== undefined && env.ANTHROPIC_API_KEY !== "") return { state: "disabled", reason: "api_key" };
  if (!fake && !hasToken) return { state: "disabled", reason: "no_token" };
  if (!fake && binary === null) return { state: "disabled", reason: "no_binary" };
  return null;
}

/** `run_active`, `window`, `paused`, `budget`, `pool_day` in that order; the budget is chat turns, share generations and previews. */
function restRefusal(env: Env, now: Date, deps: GuardDeps): Availability {
  if (runActiveMarker(env, now, deps.log)) return { state: "run_active" };
  if (deps.fake !== true) {
    const until = quietWindowEnd(now);
    if (until) return { state: "window", until };
  }
  const pause = readPause(env, now);
  if (pause) return { state: "paused", until: new Date(pause.until) };
  const dayStart = warsawMidnight(now);
  const previews = fault("settings", () => countPreviewsSince(env, dayStart));
  if (countTurnsSince(env, dayStart) + countGenerationsSince(env, dayStart) + previews >= CHAT_DAILY_TURNS) return { state: "budget" };
  // The day pool: tokens of chat, share and preview since the Warsaw midnight. The turn that crosses it finishes.
  const day = fault("settings", () => readPoolSizes(env).day);
  if (fault("usage", () => sumTokensSince(env, dayStart, ["chat", "share", "preview"]).tokens) >= day) {
    // A Warsaw day lasts 23 to 25 h, so 36 h after a day's start always falls inside the next day (plan-review F5).
    return { state: "pool_day", until: warsawMidnight(new Date(dayStart.getTime() + 36 * HOUR)) };
  }
  return { state: "ok" };
}

/** The first refusal in a fixed order, else `ok`. Never prints or returns a secret. */
export function chatAvailability(
  env: Env,
  item: Pick<ItemDetail, "state" | "summary" | "text">,
  now: Date,
  deps: GuardDeps = {},
): Availability {
  const config = configRefusal(env, deps);
  if (config) return config;
  if (item.state !== "ready" || !item.summary || !item.text) return { state: "no_context" };
  return restRefusal(env, now, deps);
}

/**
 * The settings preview's guard: every refusal of `chatAvailability` except the context rule (the item is read by the
 * operation). A faulty `settings.db` throws from the budget count, like a faulty `share.db`: nothing runs unbudgeted.
 */
export function runAvailability(env: Env, now: Date, deps: GuardDeps = {}): Availability {
  return configRefusal(env, deps) ?? restRefusal(env, now, deps);
}

export interface ChatModeResult {
  mode: "enabled" | "disabled" | "fake";
  reason?: DisabledReason;
  /** Whether the Claude CLI resolves, independent of the mode (the readiness `bin=` word). */
  bin: "found" | "missing";
}

/**
 * The configuration part of `chatAvailability`, for the readiness line: the mode (`fake` the accepted E2E `query`,
 * `enabled` token and binary and no API key, else `disabled` with the first reason in the guard's order) and the
 * binary presence, resolved independently of the mode. Informational: never a problem name.
 */
export function chatMode(env: Env, deps: { claudeExecutable?: string | null } = {}): ChatModeResult {
  const binary = deps.claudeExecutable === undefined ? resolveClaudeExecutable() : deps.claudeExecutable;
  const bin = binary === null ? "missing" : "found";
  if (env.ANTHROPIC_API_KEY !== undefined && env.ANTHROPIC_API_KEY !== "") return { mode: "disabled", reason: "api_key", bin };
  if (fakeAccepted(env)) return { mode: "fake", bin };
  if (!env.CLAUDE_CODE_OAUTH_TOKEN?.trim()) return { mode: "disabled", reason: "no_token", bin };
  if (binary === null) return { mode: "disabled", reason: "no_binary", bin };
  return { mode: "enabled", bin };
}

/** A store fault of the pool readers, with the store that failed: `faultWord` turns it into the journal word. */
export class StoreFault extends Error {
  constructor(
    readonly store: "usage" | "settings",
    cause: unknown,
  ) {
    super(`${store} store fault`, { cause });
  }
}

function fault<T>(store: "usage" | "settings", read: () => T): T {
  try {
    return read();
  } catch (e) {
    throw new StoreFault(store, e);
  }
}

/** The fixed journal word of a guard fault: the pool stores name themselves, any other fault keeps the site's own word. */
export function faultWord(e: unknown, fallback: string): string {
  if (e instanceof StoreFault) return e.store === "usage" ? "usage_db=error" : "settings_db=error";
  return fallback;
}

/** The per-thread pool, for a chat turn on an existing thread only (share and preview never call it). Throws a `StoreFault`. */
export function threadPoolRefusal(env: Env, threadId: number): { state: "ok" } | { state: "pool_thread" } {
  const size = fault("settings", () => readPoolSizes(env).thread);
  return fault("usage", () => sumThreadTokens(env, threadId).tokens) >= size ? { state: "pool_thread" } : { state: "ok" };
}
