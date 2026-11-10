/**
 * Response builders for tests of the YouTube Data API v3 client.
 *
 * Hand-written first from Google's documentation. Real responses now live in
 * `recordings/` (recorded 2026-11-07, third-party text scrubbed, key never stored).
 * `client.recorded.test.ts` runs the client on those recordings and fails if a
 * builder here invents a field the API does not send, so these stay only to
 * build scenarios a recording cannot show: errors, gaps, `upcoming`, `live`.
 */

export interface SampleVideo {
  id: string;
  title?: string;
  publishedAt: string;
  /** contentDetails.videoPublishedAt; omitted to exercise the fallback. */
  videoPublishedAt?: string | null;
}

export function channelsBody(
  channelId: string,
  uploadsPlaylistId: string,
  extra?: { customUrl?: string; videoCount?: string },
) {
  return {
    kind: "youtube#channelListResponse",
    items: [
      {
        kind: "youtube#channel",
        id: channelId,
        ...(extra?.customUrl ? { snippet: { customUrl: extra.customUrl } } : {}),
        ...(extra?.videoCount ? { statistics: { videoCount: extra.videoCount } } : {}),
        contentDetails: { relatedPlaylists: { uploads: uploadsPlaylistId } },
      },
    ],
  };
}

export function playlistBody(videos: SampleVideo[], nextPageToken?: string, totalResults: number = videos.length) {
  return {
    kind: "youtube#playlistItemListResponse",
    ...(nextPageToken ? { nextPageToken } : {}),
    pageInfo: { totalResults, resultsPerPage: 50 },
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
  audioLanguage?: string;
  defaultLanguage?: string;
}

export function videosBody(entries: SampleLength[]) {
  return {
    kind: "youtube#videoListResponse",
    items: entries.map((e) => ({
      kind: "youtube#video",
      id: e.id,
      snippet: {
        liveBroadcastContent: e.live ?? "none",
        ...(e.defaultLanguage === undefined ? {} : { defaultLanguage: e.defaultLanguage }),
        ...(e.audioLanguage === undefined ? {} : { defaultAudioLanguage: e.audioLanguage }),
      },
      contentDetails: { duration: e.duration },
    })),
  };
}

export function lengthOf(seconds: number): string {
  return `PT${seconds}S`;
}
