/**
 * Response bodies for tests of the YouTube Data API v3 client.
 *
 * These are shaped from Google's published documentation (channels.list,
 * playlistItems.list, videos.list). They are NOT recorded from real responses:
 * no API key existed when they were written. Plan row 4.12 replaces them with
 * recordings; until then they are a hand-written approximation (test-plan §2 Risk #4).
 */
import type { Length } from "../filter";

export interface SampleVideo {
  id: string;
  title?: string;
  publishedAt: string;
  /** contentDetails.videoPublishedAt; omitted to exercise the fallback. */
  videoPublishedAt?: string | null;
}

export function channelsBody(channelId: string, uploadsPlaylistId: string) {
  return {
    kind: "youtube#channelListResponse",
    items: [
      {
        kind: "youtube#channel",
        id: channelId,
        contentDetails: { relatedPlaylists: { uploads: uploadsPlaylistId } },
      },
    ],
  };
}

export function playlistBody(videos: SampleVideo[], nextPageToken?: string) {
  return {
    kind: "youtube#playlistItemListResponse",
    ...(nextPageToken ? { nextPageToken } : {}),
    items: videos.map((v) => ({
      kind: "youtube#playlistItem",
      snippet: {
        title: v.title ?? `Title ${v.id}`,
        publishedAt: v.publishedAt,
        resourceId: { kind: "youtube#video", videoId: v.id },
      },
      contentDetails: {
        videoId: v.id,
        ...(v.videoPublishedAt === null
          ? {}
          : { videoPublishedAt: v.videoPublishedAt ?? v.publishedAt }),
      },
    })),
  };
}

export interface SampleLength {
  id: string;
  duration: string;
  live?: "none" | "upcoming" | "live";
}

export function videosBody(entries: SampleLength[]) {
  return {
    kind: "youtube#videoListResponse",
    items: entries.map((e) => ({
      kind: "youtube#video",
      id: e.id,
      snippet: { liveBroadcastContent: e.live ?? "none" },
      contentDetails: { duration: e.duration },
    })),
  };
}

export function lengthOf(seconds: number): string {
  return `PT${seconds}S`;
}

export type { Length };
