import { readFileSync } from "node:fs";
import { join } from "node:path";
import { checkFeed } from "../blogs/feed-check";
import { BlockedAddressError, createGuardedFetch } from "../blogs/guarded-fetch";
import { transportTags } from "../blogs/http";
import { normalizeBlogUrl, parseSources, type Sources } from "../config/sources";
import { addSourceEntry, removeSourceEntry, setFiltersEntry, SourceEditError, type SourceEntry } from "../config/write-sources";
import { writeFileAtomic } from "../fs-atomic";
import { resolveSources, sourcesStorePath } from "../paths";
import { classifySource } from "../source-url";
import { createChannelCache, type ChannelCache } from "../youtube/channel-cache";
import { createYouTubeClient, YouTubeError, type YouTubeClient } from "../youtube/client";
import { withSourcesLock } from "./lock";

/** Why a source could not be reached, as a closed set of words: never a message, a host or a URL. */
export type SourceCause = "dns" | "timeout" | "tls" | "refused" | "reset" | "other" | `http_${number}`;

export type AddWarning = "duplicate_check_incomplete" | "no_videos" | "cache_not_updated";

export type AddResult =
  | { status: "added"; kind: "channel" | "blog"; key: string; channelId?: string; warnings: AddWarning[] }
  | {
      status: "refused";
      kind: "channel" | "blog" | "unknown";
      reason: "invalid_input" | "not_channel" | "duplicate" | "alias" | "not_feed" | "http_status" | "channel_not_found" | "no_handle" | "blocked_address";
      detail: string;
    }
  | { status: "unavailable"; kind: "channel"; reason: "no_key" }
  | { status: "temporary"; kind: "channel" | "blog"; detail: string; cause: SourceCause }
  | { status: "busy" }
  | { status: "failed"; detail: string; error?: unknown };

export type RemoveResult =
  | { status: "removed"; kind: "channel" | "blog"; key: string }
  | { status: "refused"; reason: "not_listed" | "last_channel" | "invalid_input" }
  | { status: "busy" }
  | { status: "failed"; detail: string; error?: unknown };

export interface SourceOpsDeps {
  /** Directory holding `.env`, `sources.yaml` and `data/`. */
  root: string;
  env: Record<string, string | undefined>;
  /** YouTube Data API transport. */
  fetch: typeof fetch;
  /** Blog feed check transport; default is the guarded fetch (non-public destinations refused on every hop). */
  feedFetch?: typeof fetch;
  now?: () => number;
  lock?: { staleMs?: number; waitMs?: number };
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * The cause word of a transport failure, from the status or the error's name and codes (`transportTags`, or the tags the
 * feed check put in its message). Reads no message text beyond those tags.
 */
export function sourceCause(err: unknown): SourceCause {
  const status = (err as { status?: unknown } | null)?.status;
  if (typeof status === "number" && status >= 100 && status <= 599) return `http_${status}`;
  const msg = err instanceof Error ? err.message : "";
  const http = /answered HTTP (\d{3})\b/.exec(msg);
  if (http) return `http_${http[1]}` as SourceCause;
  const wrapped = /^feed request failed \(([^)]*)\)$/.exec(msg);
  const tags = `${wrapped?.[1] ?? ""} ${transportTags(err)}`;
  if (/\b(ENOTFOUND|EAI_AGAIN)\b/.test(tags)) return "dns";
  if (/\b(ETIMEDOUT|ESOCKETTIMEDOUT|TimeoutError|AbortError|UND_ERR_CONNECT_TIMEOUT)\b/.test(tags)) return "timeout";
  if (/\b(CERT_\w+|ERR_TLS_\w+|ERR_SSL_\w+|UNABLE_TO_\w+|DEPTH_ZERO_\w+|SELF_SIGNED_\w+)\b/.test(tags)) return "tls";
  if (/\bECONNREFUSED\b/.test(tags)) return "refused";
  if (/\b(ECONNRESET|EPIPE|UND_ERR_SOCKET)\b/.test(tags)) return "reset";
  return "other";
}

/** A detail never carries a key, a token or URL userinfo. */
function clean(text: string, env: Record<string, string | undefined>): string {
  let out = text.replace(/(\/\/)[^/@\s]*@/g, "$1");
  for (const secret of [env.YOUTUBE_API_KEY?.trim()]) if (secret) out = out.split(secret).join("***");
  return out;
}

function readEffective(root: string): { path: string; text: string; sources: Sources } {
  const path = resolveSources(root).path;
  const text = readFileSync(path, "utf8");
  return { path, text, sources: parseSources(text, path) };
}

type Locked<T> = T | "busy";

export async function addSource(deps: SourceOpsDeps, input: string): Promise<AddResult> {
  const { root, env } = deps;
  const fail = (e: unknown): AddResult => ({ status: "failed", detail: clean(message(e), env), error: e });
  if (!input?.trim()) return { status: "refused", kind: "unknown", reason: "invalid_input", detail: "empty input" };

  let before: ReturnType<typeof readEffective>;
  try {
    before = readEffective(root);
  } catch (e) {
    return fail(e);
  }

  const target = classifySource(input);
  if (target.kind === "rejected") {
    const reason = target.reason === "not a URL or an @handle" || target.reason === "only http(s) URLs are supported" ? "invalid_input" : "not_channel";
    return { status: "refused", kind: "unknown", reason, detail: clean(target.reason, env) };
  }

  const warnings: AddWarning[] = [];
  let entry: SourceEntry;
  let key: string;
  let kind: "channel" | "blog";
  let channelId: string | undefined;
  let after: (() => void) | undefined;
  let recheck: (sources: Sources) => AddResult | undefined;

  if (target.kind === "blog") {
    kind = "blog";
    key = target.url;
    const wanted = normalizeBlogUrl(target.url);
    const dup = (sources: Sources): AddResult | undefined => {
      const same = sources.blogs.find((b) => normalizeBlogUrl(b.url) === wanted);
      return same
        ? { status: "refused", kind: "blog", reason: "duplicate", detail: clean(`${target.url} is already in sources.yaml as ${same.url}`, env) }
        : undefined;
    };
    const early = dup(before.sources);
    if (early) return early;
    try {
      const check = await checkFeed(deps.feedFetch ?? createGuardedFetch(), target.url);
      if (check.status === "refused") {
        return {
          status: "refused",
          kind: "blog",
          reason: /^feed request answered HTTP/.test(check.reason) ? "http_status" : "not_feed",
          detail: clean(check.reason, env),
        };
      }
    } catch (e) {
      if (e instanceof BlockedAddressError) {
        return { status: "refused", kind: "blog", reason: "blocked_address", detail: "the address is not a public destination" };
      }
      return { status: "temporary", kind: "blog", detail: clean(message(e), env), cause: sourceCause(e) };
    }
    entry = { kind: "blog", url: target.url };
    recheck = dup;
  } else {
    kind = "channel";
    const apiKey = env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) return { status: "unavailable", kind: "channel", reason: "no_key" };
    const client = createYouTubeClient({ apiKey, fetch: deps.fetch });
    const cache = createChannelCache(join(root, "data", "channels.json"), () => {});
    let channel: Awaited<ReturnType<YouTubeClient["lookupChannel"]>>;
    try {
      channel = await client.lookupChannel(target.by);
    } catch (e) {
      if (e instanceof YouTubeError && e.reason === "channel_not_found") {
        return { status: "refused", kind: "channel", reason: "channel_not_found", detail: clean(message(e), env) };
      }
      return { status: "temporary", kind: "channel", detail: clean(message(e), env), cause: sourceCause(e) };
    }
    channelId = channel.channelId;
    const ids = { channelId: channel.channelId, uploadsPlaylistId: channel.uploadsPlaylistId };
    const handle = "handle" in target.by ? target.by.handle : channel.customUrl;
    if (!handle) {
      return {
        status: "refused",
        kind: "channel",
        reason: "no_handle",
        detail: `channel ${channel.channelId} has no customUrl (@handle) to store; add it by its @handle URL`,
      };
    }
    let cacheFailed = false;
    const safeSet = (h: string, value: typeof ids) => {
      try {
        cache.set(h, value);
      } catch {
        cacheFailed = true;
      }
    };
    const sameHandle = (sources: Sources) => sources.youtube.find((y) => y.handle.toLowerCase() === handle.toLowerCase());
    const early = sameHandle(before.sources);
    if (early) {
      safeSet(early.handle, ids);
      return { status: "refused", kind: "channel", reason: "duplicate", detail: clean(`${handle} is already in sources.yaml as ${early.handle}`, env) };
    }
    const checked = new Set(before.sources.youtube.map((y) => y.handle));
    const alias = await findAlias(before.sources.youtube.map((y) => y.handle), channel.channelId, client, cache, warnings, () => (cacheFailed = true));
    if (alias) {
      return { status: "refused", kind: "channel", reason: "alias", detail: clean(`${handle} is the same channel as ${alias}, already in sources.yaml as ${alias}`, env) };
    }
    entry = { kind: "youtube", handle };
    key = handle;
    // Under the lock only handles added since the check are new: the handle itself and cached ids count, no network.
    recheck = (sources) => {
      const dup = sameHandle(sources);
      if (dup) return { status: "refused", kind: "channel", reason: "duplicate", detail: clean(`${handle} is already in sources.yaml as ${dup.handle}`, env) };
      for (const y of sources.youtube) {
        if (checked.has(y.handle)) continue;
        const known = cache.get(y.handle);
        if (!known) {
          if (!warnings.includes("duplicate_check_incomplete")) warnings.push("duplicate_check_incomplete");
        } else if (known.channelId === channel.channelId) {
          return { status: "refused", kind: "channel", reason: "alias", detail: clean(`${handle} is the same channel as ${y.handle}, already in sources.yaml as ${y.handle}`, env) };
        }
      }
      return undefined;
    };
    after = () => {
      safeSet(handle, ids);
      if (cacheFailed) warnings.push("cache_not_updated");
      if (channel.videoCount === 0) warnings.push("no_videos");
    };
  }

  const done = await withSourcesLock(
    root,
    (): AddResult => {
      try {
        const fresh = readEffective(root);
        const refused = recheck(fresh.sources);
        if (refused) return refused;
        writeFileAtomic(sourcesStorePath(root), addSourceEntry(fresh.text, entry, fresh.path));
        return { status: "added", kind, key, ...(channelId ? { channelId } : {}), warnings };
      } catch (e) {
        if (e instanceof SourceEditError && e.code === "invalid_entry") {
          return { status: "refused", kind: kind, reason: "invalid_input", detail: clean(e.message, env) };
        }
        return fail(e);
      }
    },
    { now: deps.now, ...deps.lock },
  );
  if (done === "busy") return { status: "busy" };
  if (done.status === "added") after?.();
  return done;
}

export async function removeSource(deps: SourceOpsDeps, input: string): Promise<RemoveResult> {
  const { root, env } = deps;
  const target = input?.trim() ? classifySource(input) : ({ kind: "rejected", reason: "empty" } as const);
  if (target.kind === "rejected" || (target.kind === "youtube" && !("handle" in target.by))) {
    return { status: "refused", reason: "invalid_input" };
  }
  const match = target.kind === "blog" ? { kind: "blog" as const, url: target.url } : { kind: "youtube" as const, handle: (target.by as { handle: string }).handle };
  // Refusals and a broken file are answered before the lock, so they touch nothing under data/.
  try {
    const first = readEffective(root);
    removeSourceEntry(first.text, match, first.path);
  } catch (e) {
    if (e instanceof SourceEditError && (e.code === "not_listed" || e.code === "last_channel")) {
      return { status: "refused", reason: e.code };
    }
    return { status: "failed", detail: clean(message(e), env), error: e };
  }
  const done: Locked<RemoveResult> = await withSourcesLock(
    root,
    (): RemoveResult => {
      try {
        const fresh = readEffective(root);
        const listed =
          match.kind === "blog"
            ? fresh.sources.blogs.find((b) => normalizeBlogUrl(b.url) === normalizeBlogUrl(match.url))?.url
            : fresh.sources.youtube.find((y) => y.handle.toLowerCase() === match.handle.toLowerCase())?.handle;
        const next = removeSourceEntry(fresh.text, match, fresh.path);
        writeFileAtomic(sourcesStorePath(root), next);
        return { status: "removed", kind: match.kind === "blog" ? "blog" : "channel", key: listed ?? (match.kind === "blog" ? match.url : match.handle) };
      } catch (e) {
        if (e instanceof SourceEditError && (e.code === "not_listed" || e.code === "last_channel")) {
          return { status: "refused", reason: e.code };
        }
        return { status: "failed", detail: clean(message(e), env), error: e };
      }
    },
    { now: deps.now, ...deps.lock },
  );
  return done === "busy" ? { status: "busy" } : done;
}

/** Existing handle that resolves to `channelId`; an unresolvable one is skipped and flagged as an incomplete check. */
async function findAlias(
  existing: string[],
  channelId: string,
  client: YouTubeClient,
  cache: ChannelCache,
  warnings: AddWarning[],
  onCacheFailure: () => void,
): Promise<string | undefined> {
  for (const h of existing) {
    let known = cache.get(h);
    if (!known) {
      try {
        known = await client.resolveHandle(h);
      } catch {
        if (!warnings.includes("duplicate_check_incomplete")) warnings.push("duplicate_check_incomplete");
        continue;
      }
      try {
        cache.set(h, known);
      } catch {
        onCacheFailure();
      }
    }
    if (known.channelId === channelId) return h;
  }
  return undefined;
}

export type SetFiltersResult =
  | { status: "ok" }
  | { status: "refused"; reason: "out_of_range" | "invalid_input" }
  | { status: "busy" }
  | { status: "failed"; detail: string; error?: unknown };

export const FILTER_BOUNDS = { minDurationSec: { min: 1, max: 3600 }, maxAgeDays: { min: 1, max: 60 } } as const;

/**
 * Sets `filters.min_duration_sec` and `filters.max_age_days` in the effective sources store under the same lock and
 * seeding as add/remove. Out-of-range and non-integer input is refused before the lock and touches nothing.
 */
export async function setFilters(deps: SourceOpsDeps, input: { minDurationSec: number; maxAgeDays: number }): Promise<SetFiltersResult> {
  const { root, env } = deps;
  const { minDurationSec, maxAgeDays } = input;
  if (!Number.isInteger(minDurationSec) || !Number.isInteger(maxAgeDays)) return { status: "refused", reason: "invalid_input" };
  const b = FILTER_BOUNDS;
  if (minDurationSec < b.minDurationSec.min || minDurationSec > b.minDurationSec.max || maxAgeDays < b.maxAgeDays.min || maxAgeDays > b.maxAgeDays.max) {
    return { status: "refused", reason: "out_of_range" };
  }
  try {
    const first = readEffective(root);
    setFiltersEntry(first.text, input, first.path);
  } catch (e) {
    return { status: "failed", detail: clean(message(e), env), error: e };
  }
  const done: Locked<SetFiltersResult> = await withSourcesLock(
    root,
    (): SetFiltersResult => {
      try {
        const fresh = readEffective(root);
        writeFileAtomic(sourcesStorePath(root), setFiltersEntry(fresh.text, input, fresh.path));
        return { status: "ok" };
      } catch (e) {
        return { status: "failed", detail: clean(message(e), env), error: e };
      }
    },
    { now: deps.now, ...deps.lock },
  );
  return done === "busy" ? { status: "busy" } : done;
}
