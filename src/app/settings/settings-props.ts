import { loadSources, sourcesFailureWord } from "../../core/config/sources";
import { listPreviewCandidates } from "../../core/db/item-browse";
import { engineMigrationsDir } from "../../core/db/open";
import { readOnlyHandle, withReadPass } from "../../core/db/read-only";
import { readRecipientsRow, readSettingsState, type SettingsState } from "../../core/db/settings";
import { totalsSince, withUsageRead } from "../../core/db/usage";
import { engineDbPath, resolveSources } from "../../core/paths";
import { parseRecipients, RECIPIENTS_MAX } from "../../core/mail/recipients";
import { portalLog, type LogDeps } from "../../core/portal/log";
import type { Role } from "../../core/portal/roles";
import { imagePrompt } from "../../core/settings/defaults";
import { DEFAULT_MODEL, PROMPT_KINDS, SUMMARY_MODELS, type PromptKind } from "../../core/settings/models";
import { HISTORY_CAP, MAX_PROMPT_CHARS } from "../../core/settings/operations";
import { TEST_MAILS_PER_DAY } from "../../core/settings/test-mail";
import { POOL_BOUNDS, POOL_DEFAULTS, readPoolSizes } from "../../core/settings/pool";
import { FILTER_BOUNDS } from "../../core/sources/operations";
import { engineRoot } from "../../core/status/engine-root";
import { formatWarsaw } from "../../core/status/format";
import { warsawMidnight } from "../../core/usage/warsaw-day";
import { SUBSCRIBER_CAP } from "../../core/db/newsletter";
import { subscriberCounts } from "../../core/newsletter/operations";
import type {
  DemoPoolView,
  DemoPromptView,
  DemoSettingsPageView,
  FiltersView,
  ModelView,
  PoolView,
  PromptView,
  RecipientsView,
  SettingsPageView,
  SubscribersView,
} from "./types";

type Env = Record<string, string | undefined>;

const CANDIDATES = 20;
const BOUNDS = {
  minDurationSec: [FILTER_BOUNDS.minDurationSec.min, FILTER_BOUNDS.minDurationSec.max],
  maxAgeDays: [FILTER_BOUNDS.maxAgeDays.min, FILTER_BOUNDS.maxAgeDays.max],
} as FiltersView["bounds"];

function filtersView(env: Env, log?: LogDeps): FiltersView {
  const root = engineRoot(env);
  const fallback: FiltersView = { state: "unavailable", minDurationSec: 0, maxAgeDays: 0, bounds: BOUNDS };
  if (root === null) return fallback;
  try {
    const f = loadSources(resolveSources(root).path).filters;
    return { state: "ok", minDurationSec: f.min_duration_sec, maxAgeDays: f.max_age_days, bounds: BOUNDS };
  } catch (e) {
    portalLog(`sources=${sourcesFailureWord(e)}`, {}, log);
    return fallback;
  }
}

const POOL_VIEW_BOUNDS = {
  thread: [POOL_BOUNDS.thread.min, POOL_BOUNDS.thread.max],
  day: [POOL_BOUNDS.day.min, POOL_BOUNDS.day.max],
} as PoolView["bounds"];

/** The pool sizes (`settings.db`, fail closed to „niedostępne”) and today's use (`usage.db`, `null` when unreadable). */
function poolView(env: Env, now: Date, log?: LogDeps): PoolView {
  let sizes: ReturnType<typeof readPoolSizes>;
  try {
    sizes = readPoolSizes(env);
  } catch (e) {
    // `settingsProps` journaled the store's state (`settings_db=too_new|unreadable`) once; this line names the pool read's own fault.
    portalLog("settings_db=error", { error: e }, log);
    return {
      state: "unavailable",
      thread: POOL_DEFAULTS.thread,
      day: POOL_DEFAULTS.day,
      source: "default",
      bounds: POOL_VIEW_BOUNDS,
      today: null,
    };
  }
  let today: PoolView["today"] = null;
  try {
    const read = withUsageRead(env, (db) => totalsSince(db, warsawMidnight(now), ["chat", "share", "preview"]));
    if (read.ok)
      today = {
        tokens: read.value.tokens,
        costUsd: read.value.costUsd,
        calls: read.value.calls,
        unmeasured: read.value.unmeasured,
      };
    else if (read.state === "none") today = { tokens: 0, costUsd: 0, calls: 0, unmeasured: 0 };
    else portalLog("usage_db=error", { detail: `state=${read.state}` }, log);
  } catch (e) {
    portalLog("usage_db=error", { error: e }, log);
    today = null;
  }
  return { state: "ok", thread: sizes.thread, day: sizes.day, source: sizes.source, bounds: POOL_VIEW_BOUNDS, today };
}

/**
 * The stored digest list for the owner's own form. `MAIL_TO` is never read: the server state is „no stored list”. A
 * stored value the parser refuses, or a store fault, is „niedostępne” (the store word is journaled once by the caller).
 */
function recipientsView(env: Env, log?: LogDeps): RecipientsView {
  const base = { max: RECIPIENTS_MAX, testCap: TEST_MAILS_PER_DAY };
  let stored: string | undefined;
  try {
    stored = readRecipientsRow(env);
  } catch (e) {
    portalLog("settings_db=recipients", { error: e }, log);
    return { state: "unavailable", source: "server", text: "", count: 0, ...base };
  }
  if (stored === undefined) return { state: "ok", source: "server", text: "", count: 0, ...base };
  const parsed = parseRecipients(stored);
  if (!parsed.ok) {
    portalLog("settings_db=recipients", {}, log);
    return { state: "unavailable", source: "server", text: "", count: 0, ...base };
  }
  return { state: "ok", source: "data", text: stored, count: parsed.list.length, ...base };
}

/** Counts from the read-only reader (an absent store is zeros and creates nothing); busy or faulty reads are „niedostępne” plus one fixed-word line. */
function subscribersView(env: Env, now: Date, log?: LogDeps): SubscribersView {
  const c = subscriberCounts(env, { now: () => now });
  if (c.state === "busy" || c.state === "unavailable") {
    portalLog(`newsletter_db=${c.state}`, {}, log);
    return { state: "unavailable", confirmed: 0, pending: 0, limit: SUBSCRIBER_CAP };
  }
  return { state: "ok", confirmed: c.confirmed, pending: c.pending, limit: SUBSCRIBER_CAP };
}

function modelView(state: SettingsState): ModelView {
  const options = SUMMARY_MODELS.map((id) => ({ id, isDefault: id === DEFAULT_MODEL }));
  if (state.state === "ok") {
    return { state: "ok", current: state.model, source: state.modelSource, options };
  }
  if (state.state === "absent") return { state: "ok", current: DEFAULT_MODEL, source: "image", options };
  return { state: "unavailable", current: DEFAULT_MODEL, source: "image", options };
}

/** Accepted items a preview can run on, per kind; an unreadable engine database empties the pickers only. */
function candidatesFor(env: Env, log?: LogDeps): Record<PromptKind, { id: string; title: string }[]> {
  const empty = { summarise: [], "summarise-post": [] };
  const root = engineRoot(env);
  if (root === null) return empty;
  const handle = readOnlyHandle(engineDbPath(root), engineMigrationsDir, { env });
  if (!handle.ok) return empty;
  const pass = withReadPass(
    handle,
    (db) => ({
      summarise: listPreviewCandidates(db, "video", CANDIDATES).map(({ id, title }) => ({ id, title })),
      "summarise-post": listPreviewCandidates(db, "post", CANDIDATES).map(({ id, title }) => ({ id, title })),
    }),
    { log },
  );
  return pass.ok ? pass.value : empty;
}

function promptView(
  kind: PromptKind,
  state: SettingsState,
  candidates: { id: string; title: string }[],
  model: string,
  log?: LogDeps,
): PromptView {
  const base = { kind, maxChars: MAX_PROMPT_CHARS, candidates, model, models: [...SUMMARY_MODELS] };
  if (state.state === "too_new" || state.state === "unreadable") {
    return { ...base, state: "unavailable", text: "", activeId: "default", versions: [] };
  }
  const activeId = state.state === "ok" ? state.active[kind] : "default";
  const versions = state.state === "ok" ? state.versions[kind] : [];
  const active = activeId === "default" ? undefined : versions.find((v) => v.id === activeId);
  // A pointer to a pruned version reads as the default, like the engine does; the line makes the dangling pointer visible.
  if (state.state === "ok" && activeId !== "default" && !active)
    portalLog("settings_db=dangling_active", { detail: `kind=${kind}` }, log);
  const effectiveId = active ? activeId : "default";
  let text: string;
  try {
    text = active ? active.text : imagePrompt(kind).text;
  } catch (e) {
    portalLog("prompt_image=missing", { error: e }, log);
    return { ...base, state: "unavailable", text: "", activeId: "default", versions: [] };
  }
  return {
    ...base,
    state: "ok",
    text,
    activeId: effectiveId,
    versions: versions.slice(0, HISTORY_CAP).map((v) => ({
      id: v.id,
      createdAt: formatWarsaw(v.createdAt),
      origin: v.origin,
      restoredFrom: v.restoredFrom,
      active: v.id === effectiveId,
    })),
  };
}

// DESIGN-GAP 6 (demo-account): the two example recipients of the demo view; fixed, never the stored list.
export const DEMO_RECIPIENT_EXAMPLES = ["odbiorca@przyklad.pl", "zespol@przyklad.pl"] as const;

/** The pool for a demo visitor, built field by field: today's use keeps tokens and call counts, never a USD amount. */
function demoPool(pool: PoolView): DemoPoolView {
  return {
    state: pool.state,
    thread: pool.thread,
    day: pool.day,
    source: pool.source,
    bounds: pool.bounds,
    today:
      pool.today === null
        ? null
        : { tokens: pool.today.tokens, calls: pool.today.calls, unmeasured: pool.today.unmeasured },
  };
}

/**
 * One prompt for a demo visitor: which prompt is in force, the model, the version count and the newest save date. It
 * reads the version list's metadata only: no prompt body is read, so none can reach the props.
 */
function demoPromptView(kind: PromptKind, state: SettingsState, model: string): DemoPromptView {
  const versions = state.state === "ok" ? state.versions[kind] : [];
  const activeId = state.state === "ok" ? state.active[kind] : "default";
  const newest = versions[0];
  return {
    kind,
    model,
    source: activeId !== "default" && versions.some((v) => v.id === activeId) ? "saved" : "default",
    versionCount: versions.length,
    lastSavedAt: newest ? formatWarsaw(newest.createdAt) : null,
    maxChars: MAX_PROMPT_CHARS,
  };
}

/** The settings page for a demo visitor: nothing here reads the stored recipients, a prompt body, a candidate title or a cost. */
function demoSettingsProps(env: Env, log: LogDeps | undefined, now: Date): DemoSettingsPageView {
  const state = readSettingsState(env);
  if (state.state === "too_new" || state.state === "unreadable")
    portalLog(`settings_db=${state.state}`, { error: state.fault }, log);
  const model = modelView(state);
  return {
    demo: true,
    filters: filtersView(env, log),
    model,
    prompts: PROMPT_KINDS.map((kind) => demoPromptView(kind, state, model.current)),
    pool: demoPool(poolView(env, now, log)),
    recipients: { examples: DEMO_RECIPIENT_EXAMPLES, max: RECIPIENTS_MAX, testCap: TEST_MAILS_PER_DAY },
    subscribers: subscribersView(env, now, log),
  };
}

/**
 * Everything `/settings` shows, from one request-time pass: the filters from the effective sources file, the model and
 * the prompts from `settings.db`, the preview candidates from the engine database (read-only). Each section degrades to
 * „niedostępne” on its own fault (one `settings_db=<word>` line); nothing here throws.
 */
export function settingsProps(env: Env, log: LogDeps | undefined, now: Date, role: "demo"): DemoSettingsPageView;
export function settingsProps(env: Env, log?: LogDeps, now?: Date, role?: "owner"): SettingsPageView;
export function settingsProps(
  env: Env,
  log?: LogDeps,
  now: Date = new Date(),
  role: Role = "owner",
): SettingsPageView | DemoSettingsPageView {
  // The role decides the shape here on the server: a demo visitor never gets the owner's view (and a guest never reaches this).
  if (role === "demo") return demoSettingsProps(env, log, now);
  const state = readSettingsState(env);
  if (state.state === "too_new" || state.state === "unreadable")
    portalLog(`settings_db=${state.state}`, { error: state.fault }, log);
  const model = modelView(state);
  const candidates = candidatesFor(env, log);
  return {
    filters: filtersView(env, log),
    model,
    prompts: PROMPT_KINDS.map((kind) => promptView(kind, state, candidates[kind], model.current, log)),
    pool: poolView(env, now, log),
    recipients: recipientsView(env, log),
    subscribers: subscribersView(env, now, log),
  };
}
