import { describe, expect, it } from "vitest";
import { createYouTubeClient } from "./client";
import { channelsBody, playlistBody, videosBody } from "./doc-shaped-samples";
import channels from "./recordings/channels.json";
import playlistItems from "./recordings/playlistItems.json";
import videos from "./recordings/videos.json";

const RECORDINGS: Record<string, unknown> = { channels, playlistItems, videos };

function recordedClient() {
  const fetchRecording = (async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const body = RECORDINGS[url.pathname.split("/").pop() ?? ""];
    return new Response(JSON.stringify(body), { status: 200 });
  }) as typeof fetch;
  return createYouTubeClient({ apiKey: "test-key", fetch: fetchRecording });
}

/** Paths present in `sample` but absent from `recorded`: a builder inventing a field the API does not send. */
function inventedPaths(sample: unknown, recorded: unknown, path = ""): string[] {
  if (Array.isArray(sample)) {
    const first = Array.isArray(recorded) ? recorded[0] : undefined;
    return sample.flatMap((item) => inventedPaths(item, first, `${path}[]`));
  }
  if (sample === null || typeof sample !== "object") return [];
  const target = (recorded ?? {}) as Record<string, unknown>;
  return Object.entries(sample).flatMap(([key, value]) => {
    const next = `${path}.${key}`;
    return key in target ? inventedPaths(value, target[key], next) : [next];
  });
}

describe("client against recorded Data API responses", () => {
  it("resolveHandle reads the recorded channel", async () => {
    const { channelId, uploadsPlaylistId } = await recordedClient().resolveHandle("@any");
    expect(channelId).toBe(channels.items[0].id);
    expect(uploadsPlaylistId).toBe(channels.items[0].contentDetails.relatedPlaylists.uploads);
  });

  it("lookupChannel reads the recorded handle and video count", async () => {
    const info = await recordedClient().lookupChannel({ id: channels.items[0].id });
    expect(info.customUrl).toBe("@przeprogramowani");
    expect(info.videoCount).toEqual(expect.any(Number));
    expect(info.videoCount).toBe(Number(channels.items[0].statistics.videoCount));
  });

  it("listUploads reads the recorded items, newest first, and sees the next page", async () => {
    const { videos: listed, hasMore } = await recordedClient().listUploads("UUany");
    expect(listed.map((v) => v.id)).toEqual(playlistItems.items.map((i) => i.contentDetails.videoId));
    expect(listed[0].publishedAt).toBe(playlistItems.items[0].contentDetails.videoPublishedAt);
    const dates = listed.map((v) => v.publishedAt);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(hasMore).toBe(true);
  });

  it("lookupVideos turns every recorded duration into seconds and reads the recorded audio language", async () => {
    const ids = videos.items.map((v) => v.id);
    const facts = await recordedClient().lookupVideos(ids);
    for (const item of videos.items) {
      expect(facts.get(item.id)).toEqual({
        length: { seconds: expect.any(Number) },
        audioLanguage: item.snippet.defaultAudioLanguage,
      });
      expect(item.snippet.defaultAudioLanguage).toBe("pl");
    }
  });
});

describe("test builders stay within the recorded shape", () => {
  it("channelsBody invents no field", () => {
    expect(inventedPaths(channelsBody("UC1", "UU1"), channels)).toEqual([]);
  });

  it("channelsBody with extra fields invents no field", () => {
    expect(inventedPaths(channelsBody("UC1", "UU1", { customUrl: "@a", videoCount: "3" }), channels)).toEqual([]);
  });

  it("playlistBody invents no field", () => {
    const sample = playlistBody([{ id: "v1", publishedAt: "2026-01-01T00:00:00Z" }], "token");
    expect(inventedPaths(sample, { ...playlistItems, nextPageToken: "recorded" })).toEqual([]);
  });

  it("videosBody invents no field", () => {
    expect(inventedPaths(videosBody([{ id: "v1", duration: "PT1S", audioLanguage: "pl", defaultLanguage: "pl" }]), videos)).toEqual([]);
  });
});
