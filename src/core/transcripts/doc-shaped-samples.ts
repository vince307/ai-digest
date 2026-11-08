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

export function playerBody(opts: { status: string; reason?: string; tracks?: SampleTrack[] }) {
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

export const STDERR_HTTP_429 = [
  "[youtube] Extracting URL: https://www.youtube.com/watch?v=sample",
  "ERROR: Unable to download webpage: HTTP Error 429: Too Many Requests",
].join("\n");
