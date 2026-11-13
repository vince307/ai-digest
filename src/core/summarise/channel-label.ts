// Kept apart from `input.ts`, whose module-level prompt paths use `import.meta.url` with `new URL` and cannot be
// bundled into the portal (the item list and detail need only these labels).
import { readFileSync } from "node:fs";
import { channelCacheFileSchema } from "../youtube/channel-cache";

/** channelId -> handle from the handle cache; a missing or corrupt file is an empty map. */
export function channelLabels(path: string): Map<string, string> {
  const map = new Map<string, string>();
  try {
    const entries = channelCacheFileSchema.parse(JSON.parse(readFileSync(path, "utf8")));
    for (const [handle, entry] of Object.entries(entries)) map.set(entry.channelId, handle);
  } catch {
    map.clear();
  }
  return map;
}

/** The handle for a channel id, or the id itself when the cache does not know it. */
export function labelFor(map: Map<string, string>, channelId: string): string {
  return map.get(channelId) ?? channelId;
}
