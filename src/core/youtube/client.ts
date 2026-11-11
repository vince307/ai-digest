import { z } from "zod";
import { describeError } from "../fatal";
import { parseIsoDuration, type Length } from "../filter";

const BASE = "https://www.googleapis.com/youtube/v3/";
const BATCH = 50;
const TIMEOUT_MS = 30_000;

/**
 * Carries no `cause` and no raw error text: the Data API takes `key=` in the URL,
 * so printing a caught transport error would print the key (test-plan Risk #7).
 */
export class YouTubeError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly reason: string,
  ) {
    super(message);
    this.name = "YouTubeError";
  }
}

export interface VideoFacts {
  length: Length;
  /** `snippet.defaultAudioLanguage` as returned (not normalised); null when absent or blank. */
  audioLanguage: string | null;
}

export interface UploadedVideo {
  id: string;
  title: string;
  publishedAt: string;
}

export interface YouTubeClient {
  resolveHandle(handle: string): Promise<{ channelId: string; uploadsPlaylistId: string }>;
  listUploads(playlistId: string): Promise<{ videos: UploadedVideo[]; hasMore: boolean }>;
  lookupVideos(ids: string[]): Promise<Map<string, VideoFacts>>;
  lookupChannel(by: ChannelLookup): Promise<ChannelInfo>;
}

export type ChannelLookup = { handle: string } | { id: string } | { username: string };

export interface ChannelInfo {
  channelId: string;
  uploadsPlaylistId: string;
  customUrl?: string;
  videoCount?: number;
}

const channelsSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        contentDetails: z.object({ relatedPlaylists: z.object({ uploads: z.string() }) }),
        snippet: z.object({ customUrl: z.string().optional() }).optional(),
        statistics: z.object({ videoCount: z.coerce.number().optional() }).optional(),
      }),
    )
    .optional(),
});

type ChannelItem = NonNullable<z.infer<typeof channelsSchema>["items"]>[number];

const toIds = (item: ChannelItem) => ({
  channelId: item.id,
  uploadsPlaylistId: item.contentDetails.relatedPlaylists.uploads,
});

const playlistSchema = z.object({
  pageInfo: z.object({ totalResults: z.number() }).optional(),
  nextPageToken: z.string().optional(),
  items: z
    .array(
      z.object({
        snippet: z.object({
          title: z.string(),
          publishedAt: z.iso.datetime(),
          resourceId: z.object({ videoId: z.string() }),
        }),
        contentDetails: z.object({
          videoId: z.string(),
          videoPublishedAt: z.iso.datetime().optional(),
        }),
      }),
    )
    .optional(),
});

const videosSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({ liveBroadcastContent: z.string(), defaultAudioLanguage: z.string().optional() }),
        contentDetails: z.object({ duration: z.string() }),
      }),
    )
    .optional(),
});

export function createYouTubeClient(opts: { apiKey: string; fetch: typeof fetch }): YouTubeClient {
  const { apiKey } = opts;
  const secrets = [
    apiKey,
    encodeURIComponent(apiKey),
    new URLSearchParams({ k: apiKey }).toString().slice(2), // what `url.searchParams` serializes
  ].filter((s, i, all) => s.length > 0 && all.indexOf(s) === i);
  const redact = (text: string) => secrets.reduce((acc, s) => acc.split(s).join("[redacted]"), text);
  const fail = (message: string, status: number | null, reason: string) =>
    new YouTubeError(redact(message), status, redact(reason));

  async function get<T>(endpoint: string, params: Record<string, string>, schema: z.ZodType<T>): Promise<T> {
    const url = new URL(endpoint, BASE);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set("key", apiKey);

    let res: Response;
    try {
      res = await opts.fetch(url.href, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      const detail = describeError(err, redact);
      throw fail(`${endpoint} request failed: ${detail}`, null, "network");
    }

    if (!res.ok) {
      let reason = "http_error";
      try {
        const body = (await res.json()) as { error?: { errors?: { reason?: unknown }[] } };
        const first = body.error?.errors?.[0]?.reason;
        if (typeof first === "string") reason = first;
      } catch {
        // body is not JSON; the status alone is reported
      }
      throw fail(`${endpoint} returned HTTP ${res.status} (${reason})`, res.status, reason);
    }

    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw fail(`${endpoint} returned a body that is not JSON`, res.status, "bad_response");
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      throw fail(`${endpoint} response has an unexpected shape`, res.status, "bad_response");
    }
    return parsed.data;
  }

  return {
    async lookupChannel(by) {
      const filter: Record<string, string> =
        "handle" in by ? { forHandle: by.handle } : "id" in by ? { id: by.id } : { forUsername: by.username };
      const body = await get(
        "channels",
        { part: "snippet,contentDetails,statistics", ...filter },
        channelsSchema,
      );
      const item = body.items?.[0];
      if (!item) throw fail(`no channel found for ${Object.values(filter)[0]}`, 200, "channel_not_found");
      return { ...toIds(item), customUrl: item.snippet?.customUrl, videoCount: item.statistics?.videoCount };
    },

    async resolveHandle(handle) {
      const body = await get("channels", { part: "contentDetails", forHandle: handle }, channelsSchema);
      const item = body.items?.[0];
      if (!item) throw fail(`no channel found for handle ${handle}`, 200, "handle_not_found");
      return toIds(item);
    },

    async listUploads(playlistId) {
      const body = await get(
        "playlistItems",
        { part: "snippet,contentDetails", maxResults: String(BATCH), playlistId },
        playlistSchema,
      );
      if (!body.items || body.items.length === 0) {
        // Only positive evidence counts as "no uploads": an empty list alone is not read as "no news".
        if (body.pageInfo?.totalResults === 0) return { videos: [], hasMore: false };
        throw fail(`playlist ${playlistId} returned no items`, 200, "empty_uploads");
      }
      return {
        videos: body.items.map((item) => ({
          id: item.contentDetails.videoId,
          title: item.snippet.title,
          publishedAt: item.contentDetails.videoPublishedAt ?? item.snippet.publishedAt,
        })),
        hasMore: body.nextPageToken !== undefined,
      };
    },

    async lookupVideos(ids) {
      // An id the API did not return (private, deleted) is a Map miss, distinct from "unknown".
      const result = new Map<string, VideoFacts>();
      for (let i = 0; i < ids.length; i += BATCH) {
        const batch = ids.slice(i, i + BATCH);
        const body = await get("videos", { part: "contentDetails,snippet", id: batch.join(",") }, videosSchema);
        for (const item of body.items ?? []) {
          const seconds = parseIsoDuration(item.contentDetails.duration);
          const language = item.snippet.defaultAudioLanguage?.trim();
          const audioLanguage = language ? item.snippet.defaultAudioLanguage! : null;
          const unknown = item.snippet.liveBroadcastContent !== "none" || seconds === null;
          result.set(item.id, { length: unknown ? "unknown" : { seconds }, audioLanguage });
        }
      }
      return result;
    },
  };
}
