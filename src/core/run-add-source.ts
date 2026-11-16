import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { resolveSources, sourcesStorePath } from "./paths";
import { checkFeed } from "./blogs/feed-check";
import { normalizeBlogUrl, parseSources } from "./config/sources";
import { addSourceEntry, type SourceEntry } from "./config/write-sources";
import { writeFileAtomic } from "./fs-atomic";
import { classifySource } from "./source-url";
import { createChannelCache, type ChannelCache } from "./youtube/channel-cache";
import { createYouTubeClient, YouTubeError, type YouTubeClient } from "./youtube/client";

export interface RunAddSourceDeps {
  /** Directory holding `.env`, `sources.yaml` and `data/`. */
  root: string;
  env: Record<string, string | undefined>;
  fetch: typeof fetch;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunAddSourceDeps(root: string): RunAddSourceDeps {
  return {
    root,
    env: process.env,
    fetch,
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** Exit codes: 0 added, 1 refused after a check, 2 nothing ran (usage, bad config, missing key, transport failure). */
export async function runAddSource(deps: RunAddSourceDeps, input: string | undefined): Promise<number> {
  const { err, out } = deps;
  if (!input?.trim()) {
    err("Usage: add-source <url>");
    return 2;
  }
  const path = resolveSources(deps.root).path;
  const storePath = sourcesStorePath(deps.root);
  let text: string;
  let sources: ReturnType<typeof parseSources>;
  try {
    text = readFileSync(path, "utf8");
    sources = parseSources(text, path);
  } catch (e) {
    err(message(e));
    return 2;
  }

  const target = classifySource(input);
  if (target.kind === "rejected") {
    err(`Refused ${input.trim()}: ${target.reason}`);
    return 1;
  }

  const save = (entry: SourceEntry): number | null => {
    let next: string;
    try {
      next = addSourceEntry(text, entry, path);
    } catch (e) {
      err(`Refused: ${message(e)}`);
      return 1;
    }
    try {
      mkdirSync(dirname(storePath), { recursive: true });
      writeFileAtomic(storePath, next);
    } catch (e) {
      err(`Could not write ${storePath}: ${message(e)}`);
      return 2;
    }
    return null;
  };

  if (target.kind === "blog") {
    const key = normalizeBlogUrl(target.url);
    const same = sources.blogs.find((b) => normalizeBlogUrl(b.url) === key);
    if (same) {
      err(`Refused: ${target.url} is already in sources.yaml as ${same.url}`);
      return 1;
    }
    try {
      const check = await checkFeed(deps.fetch, target.url);
      if (check.status === "refused") {
        err(`Refused ${target.url}: ${check.reason}`);
        return 1;
      }
    } catch (e) {
      err(message(e));
      return 2;
    }
    const failed = save({ kind: "blog", url: target.url });
    if (failed !== null) return failed;
    out(`Added blog ${target.url}`);
    return 0;
  }

  const apiKey = deps.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) {
    err("YOUTUBE_API_KEY is missing or empty; set it in .env (see .env.example)");
    return 2;
  }
  const client = createYouTubeClient({ apiKey, fetch: deps.fetch });
  const cache = createChannelCache(join(deps.root, "data", "channels.json"), err);

  let channel: Awaited<ReturnType<YouTubeClient["lookupChannel"]>>;
  try {
    channel = await client.lookupChannel(target.by);
  } catch (e) {
    err(message(e));
    return e instanceof YouTubeError && e.reason === "channel_not_found" ? 1 : 2;
  }
  const ids = { channelId: channel.channelId, uploadsPlaylistId: channel.uploadsPlaylistId };

  const handle = "handle" in target.by ? target.by.handle : channel.customUrl;
  if (!handle) {
    err(`Refused: channel ${channel.channelId} has no customUrl (@handle) to store; add it by its @handle URL`);
    return 1;
  }

  const safeSet = (h: string) => {
    try {
      cache.set(h, ids);
    } catch (e) {
      err(`Warning: could not update the handle cache: ${message(e)}`);
    }
  };

  const sameHandle = sources.youtube.find((y) => y.handle.toLowerCase() === handle.toLowerCase());
  if (sameHandle) {
    safeSet(sameHandle.handle);
    err(`Refused: ${handle} is already in sources.yaml as ${sameHandle.handle}`);
    return 1;
  }
  const alias = await findAlias(sources.youtube.map((y) => y.handle), channel.channelId, client, cache, err);
  if (alias) {
    err(`Refused: ${handle} is the same channel as ${alias}, already in sources.yaml as ${alias}`);
    return 1;
  }

  const failed = save({ kind: "youtube", handle });
  if (failed !== null) return failed;
  safeSet(handle);
  out(`Added ${handle} (channel ${channel.channelId})`);
  if (channel.videoCount === 0) err(`Warning: ${handle} reports no videos; it will have nothing to collect yet`);
  return 0;
}

/** Existing handle that resolves to `channelId`; unresolvable ones are skipped with a warning. */
async function findAlias(
  existing: string[],
  channelId: string,
  client: YouTubeClient,
  cache: ChannelCache,
  warn: (line: string) => void,
): Promise<string | undefined> {
  for (const h of existing) {
    let known = cache.get(h);
    if (!known) {
      try {
        known = await client.resolveHandle(h);
      } catch (e) {
        warn(`Warning: could not resolve ${h} for the duplicate check; skipped (${message(e)})`);
        continue;
      }
      try {
        cache.set(h, known);
      } catch (e) {
        warn(`Warning: could not update the handle cache: ${message(e)}`);
      }
    }
    if (known.channelId === channelId) return h;
  }
  return undefined;
}
