/**
 * Response builders for tests of the transcript probe: shapes a residential IP cannot record.
 *
 * NOT recordings. Real responses live in `recordings/` (recorded 2026-11-08 from a Mac on a residential IP:
 * InnerTube `player` JSON reduced to `playabilityStatus.status` and `captionTracks[]`, `timedtext` XML and
 * yt-dlp VTT with every third-party text node replaced by `[scrubbed]`, timings and tag structure kept).
 * The builders below (a `LOGIN_REQUIRED` player answer, HTTP 429, a `g-recaptcha` watch page, a consent
 * interstitial, yt-dlp "Sign in to confirm you're not a bot" and "HTTP Error 429" stderr) follow the
 * third-party reports cited in `context/changes/server-transcript-probe/research.md` § 1, not an
 * observed datacenter answer.
 */

export interface SampleTrack {
  languageCode: string;
  kind?: string;
}

/**
 * `defaultCaption` adds the `audioTracks` / `defaultAudioTrackIndex` pair of a video with auto-dubbed audio: one
 * audio track per dub, each listing every caption track with the original's ASR track first, and the default
 * (original) audio track at `defaultAudioTrackIndex`. Shape observed live on 2026-11-10 (ANDROID InnerTube answer
 * of an English talk with 18 dubs: 19 `asr` tracks sorted by name, `bn` first, default audio `en-US.4`).
 */
export function playerBody(opts: { status: string; reason?: string; tracks?: SampleTrack[]; defaultCaption?: number }) {
  return {
    playabilityStatus: { status: opts.status, ...(opts.reason ? { reason: opts.reason } : {}) },
    ...(opts.tracks
      ? {
          captions: {
            playerCaptionsTracklistRenderer: {
              captionTracks: opts.tracks.map((t) => ({
                baseUrl: `https://www.youtube.com/api/timedtext?v=sample&lang=${t.languageCode}`,
                languageCode: t.languageCode,
                ...(t.kind ? { kind: t.kind } : {}),
              })),
              ...(opts.defaultCaption !== undefined
                ? {
                    audioTracks: [0, 1].map((n) => ({
                      audioTrackId: `dub${n}.10`,
                      captionTrackIndices: [opts.defaultCaption!, ...opts.tracks!.map((_, i) => i).filter((i) => i !== opts.defaultCaption)],
                    })),
                    defaultAudioTrackIndex: 1,
                  }
                : {}),
            },
          },
        }
      : {}),
  };
}

export function loginRequiredPlayer() {
  return playerBody({ status: "LOGIN_REQUIRED", reason: "Sign in to confirm you're not a bot" });
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

/** A watch page; `player` is inlined the way the real page does (`var ytInitialPlayerResponse = {...};`). */
export function watchPage(player?: unknown): string {
  const inline = player === undefined ? "" : `<script>var ytInitialPlayerResponse = ${JSON.stringify(player)};</script>`;
  return `<!DOCTYPE html><html><head><title>sample</title></head><body>${inline}</body></html>`;
}

export function captchaPage(): string {
  return `<!DOCTYPE html><html><body><form><div class="g-recaptcha" data-sitekey="x"></div></form></body></html>`;
}

/** A page with no player response at all, served from another host (consent interstitial). */
export function consentPage(): string {
  return `<!DOCTYPE html><html><body><form action="https://consent.youtube.com/save"><button>Accept</button></form></body></html>`;
}

export function htmlResponse(body: string, opts: { status?: number; url?: string } = {}): Response {
  const res = new Response(body, { status: opts.status ?? 200, headers: { "content-type": "text/html" } });
  if (opts.url) Object.defineProperty(res, "url", { value: opts.url });
  return res;
}

export const STDERR_SIGN_IN = [
  "[youtube] Extracting URL: https://www.youtube.com/watch?v=sample",
  "[youtube] sample: Downloading webpage",
  "ERROR: [youtube] sample: Sign in to confirm you’re not a bot. Use --cookies-from-browser or --cookies for the authentication.",
].join("\n");

/** yt-dlp 2026.10.26 wording of a session rate limit; it also contains "not available", so it must not read as unavailable. */
export const STDERR_RATE_LIMITED = [
  "[youtube] Extracting URL: https://www.youtube.com/watch?v=sample",
  "[youtube] sample: Downloading webpage",
  "ERROR: [youtube] sample: Video unavailable. This content isn't available, try again later. The current session has been rate-limited by YouTube for up to an hour.",
].join("\n");

export const STDERR_HTTP_429 = [
  "[youtube] Extracting URL: https://www.youtube.com/watch?v=sample",
  "ERROR: Unable to download webpage: HTTP Error 429: Too Many Requests",
].join("\n");

/**
 * Age gate: wording NOT observed live (the residential recording IP is never age-gated); it follows yt-dlp and
 * InnerTube reports. A different phrase would read as `blocked` and be retried, not lost.
 */
export function ageGatePlayer() {
  return playerBody({
    status: "LOGIN_REQUIRED",
    reason: "Sign in to confirm your age. This video may be inappropriate for some users.",
  });
}

export const STDERR_AGE_GATE = [
  "[youtube] Extracting URL: https://www.youtube.com/watch?v=sample",
  "ERROR: [youtube] sample: Sign in to confirm your age. This video may be inappropriate for some users.",
].join("\n");

/** Classic timedtext (`<text start="seconds">`): the format the recordings (srv3) do not cover. */
export function classicTimedtext(): string {
  return [
    `<?xml version="1.0" encoding="utf-8" ?><transcript>`,
    `<text start="28.5" dur="2.4">Pierwsza linia</text>`,
    `<text start="3671.2" dur="1.1">Druga &amp; ostatnia</text>`,
    `</transcript>`,
  ].join("\n");
}

/** A rolling auto-caption VTT with distinct words: each caption line shows up in three cues. */
export function rollingVtt(): string {
  return [
    "WEBVTT",
    "Kind: captions",
    "Language: pl",
    "",
    "00:00:01.000 --> 00:00:03.000 align:start position:0%",
    " ",
    "alfa<00:00:01.500><c> beta</c>",
    "",
    "00:00:03.000 --> 00:00:03.010 align:start position:0%",
    "alfa beta",
    " ",
    "",
    "00:00:03.010 --> 00:00:05.000 align:start position:0%",
    "alfa beta",
    "gamma<00:00:04.000><c> delta</c>",
    "",
    "00:00:05.000 --> 00:00:05.010 align:start position:0%",
    "gamma delta",
    " ",
    "",
    "00:00:05.010 --> 00:01:10.000 align:start position:0%",
    "gamma delta",
    "epsilon",
    "",
  ].join("\n");
}
