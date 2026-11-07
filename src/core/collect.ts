import { decideByLength, isTooOld, type Length } from "./filter";
import type { Sources } from "./config/sources";
import type { ItemStore } from "./db/items";
import type { ChannelCache } from "./youtube/channel-cache";
import type { YouTubeClient } from "./youtube/client";

export type ChannelReport =
  | {
      handle: string;
      status: "ok";
      added: number;
      accepted: number;
      tooShort: number;
      tooOld: number;
      pending: number;
      resolved: number;
      truncated: boolean;
    }
  | { handle: string; status: "failed"; reason: string };

export interface CollectReport {
  channels: ChannelReport[];
}

export interface CollectDeps {
  sources: Sources;
  client: YouTubeClient;
  store: ItemStore;
  cache: ChannelCache;
  now: () => Date;
  log: { info(message: string): void; warn(message: string): void };
}

export async function collect(deps: CollectDeps): Promise<CollectReport> {
  const channels: ChannelReport[] = [];
  for (const { handle } of deps.sources.youtube) {
    try {
      channels.push(await collectChannel(deps, handle));
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      deps.log.warn(`${handle}: failed: ${reason}`);
      channels.push({ handle, status: "failed", reason });
    }
  }
  return { channels };
}

async function collectChannel(deps: CollectDeps, handle: string): Promise<ChannelReport> {
  const { client, store, cache, now, sources } = deps;
  const { min_duration_sec: minSec, max_age_days: maxAge } = sources.filters;

  let entry = cache.get(handle);
  if (!entry) {
    entry = await client.resolveHandle(handle);
    cache.set(handle, entry);
  }

  // Network first; nothing is written until every call for this channel succeeded.
  const { videos, hasMore } = await client.listUploads(entry.uploadsPlaylistId);
  const known = store.knownIds(videos.map((v) => v.id));
  const fresh = videos.filter((v) => !known.has(v.id));
  const current = now();
  const old = new Set(fresh.filter((v) => isTooOld(v.publishedAt, current, maxAge)).map((v) => v.id));
  const pendingIds = store.pendingIds(entry.channelId);
  const lookupIds = [...new Set([...fresh.filter((v) => !old.has(v.id)).map((v) => v.id), ...pendingIds])];
  const lengths = lookupIds.length > 0 ? await client.lookupLengths(lookupIds) : new Map<string, Length>();
  const lengthOf = (id: string): Length => lengths.get(id) ?? "unknown";

  const report = { added: 0, accepted: 0, tooShort: 0, tooOld: 0, pending: 0, resolved: 0 };
  store.inTransaction(() => {
    for (const v of fresh) {
      const length = lengthOf(v.id);
      const status = old.has(v.id) ? "too_old" : decideByLength(length, minSec);
      const durationSec = status === "accepted" || status === "too_short" ? (length as { seconds: number }).seconds : null;
      const inserted = store.insertItem({
        id: v.id,
        sourceId: entry.channelId,
        title: v.title,
        url: `https://www.youtube.com/watch?v=${v.id}`,
        publishedAt: v.publishedAt,
        seenAt: current.toISOString(),
        kind: "video",
        durationSec,
        filterStatus: status,
      });
      if (!inserted) continue;
      report.added++;
      if (status === "accepted") report.accepted++;
      else if (status === "too_short") report.tooShort++;
      else if (status === "too_old") report.tooOld++;
      else report.pending++;
    }
    for (const id of pendingIds) {
      const length = lengthOf(id);
      const status = decideByLength(length, minSec);
      if (status === "pending") continue;
      store.resolvePending(id, (length as { seconds: number }).seconds, status);
      report.resolved++;
    }
  });

  const truncated = hasMore && fresh.length === videos.length && old.size === 0;
  if (truncated) deps.log.warn(`${handle}: the first page of uploads is all new; older videos may be missed`);
  deps.log.info(`${handle}: ${report.added} new, ${report.resolved} resolved`);
  return { handle, status: "ok", ...report, truncated };
}
