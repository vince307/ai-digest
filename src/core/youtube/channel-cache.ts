import { readFileSync } from "node:fs";
import { z } from "zod";
import { writeFileAtomic } from "../fs-atomic";

export interface ChannelEntry {
  channelId: string;
  uploadsPlaylistId: string;
}

export interface ChannelCache {
  get(handle: string): ChannelEntry | undefined;
  set(handle: string, entry: ChannelEntry): void;
}

export const channelCacheFileSchema = z.record(z.string(), z.object({ channelId: z.string(), uploadsPlaylistId: z.string() }));

/** Handle -> channel ids, persisted atomically; a missing or corrupt file is an empty cache. */
export function createChannelCache(path: string, warn: (message: string) => void): ChannelCache {
  let entries: Record<string, ChannelEntry> | undefined;

  function load(): Record<string, ChannelEntry> {
    if (entries) return entries;
    try {
      entries = channelCacheFileSchema.parse(JSON.parse(readFileSync(path, "utf8")));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        warn(`Ignoring unreadable handle cache ${path}; handles will be resolved again`);
      }
      entries = {};
    }
    return entries;
  }

  return {
    get: (handle) => load()[handle],
    set(handle, entry) {
      const next = { ...load(), [handle]: entry };
      writeFileAtomic(path, JSON.stringify(next, null, 2));
      entries = next;
    },
  };
}
