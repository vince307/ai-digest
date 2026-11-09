import {
  YoutubeTranscript,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptNotAvailableLanguageError,
  YoutubeTranscriptVideoUnavailableError,
} from "youtube-transcript";
import { sanitizeDetail, type ProbeResult, type ProbeVideo } from "./types";

export interface PrimaryDeps {
  fetch: typeof fetch;
  now: () => number;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const BLOCK_REASON = /confirm you|not a bot|sign in/i;
const UNAVAILABLE_REASON = /unavailable|private/i;
const INLINE_PLAYABILITY = /"playabilityStatus":\s*\{\s*"status":\s*"([A-Z_]+)"(?:\s*,\s*"reason":\s*"([^"]*)")?/;

interface Observation {
  /** Playability seen in an InnerTube answer or an inline watch-page player response. */
  playability: { status: string; reason?: string; source: string }[];
  httpStatuses: { status: number; path: string }[];
  captcha: boolean;
  trackLanguages: string[] | undefined;
  timedOut: boolean;
  lastWatch?: { status: number; host: string };
}

function requestUrl(input: string | URL | Request): URL {
  return new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
}

function observingFetch(inner: typeof fetch, timeoutMs: number, obs: Observation): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = requestUrl(input);
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
    let res: Response;
    try {
      res = await inner(input, { ...init, signal });
    } catch (err) {
      if (timeout.aborted) obs.timedOut = true;
      throw err;
    }
    obs.httpStatuses.push({ status: res.status, path: url.pathname });
    try {
      if (url.pathname === "/youtubei/v1/player") {
        const body = (await res.clone().json()) as {
          playabilityStatus?: { status?: string; reason?: string };
          captions?: { playerCaptionsTracklistRenderer?: { captionTracks?: { languageCode?: string }[] } };
        };
        if (body.playabilityStatus?.status) {
          obs.playability.push({
            status: body.playabilityStatus.status,
            reason: body.playabilityStatus.reason,
            source: "player",
          });
        }
        const tracks = body.captions?.playerCaptionsTracklistRenderer?.captionTracks;
        obs.trackLanguages = (tracks ?? []).map((t) => t.languageCode ?? "?");
      } else if (url.pathname === "/watch") {
        const html = await res.clone().text();
        obs.lastWatch = { status: res.status, host: requestHost(res, url) };
        if (html.includes('class="g-recaptcha"')) obs.captcha = true;
        const m = INLINE_PLAYABILITY.exec(html);
        if (m) obs.playability.push({ status: m[1], reason: m[2], source: "watch page" });
      }
    } catch {
      // The body was not what we expected; the library gets the original response and classifies the rest.
    }
    return res;
  }) as typeof fetch;
}

function requestHost(res: Response, fallback: URL): string {
  try {
    return new URL(res.url || fallback.href).host;
  } catch {
    return fallback.host;
  }
}

function classify(err: unknown, obs: Observation, video: ProbeVideo): Pick<ProbeResult, "result" | "detail"> {
  const login = obs.playability.find((p) => p.status === "LOGIN_REQUIRED");
  const reasoned = obs.playability.find((p) => p.reason && BLOCK_REASON.test(p.reason));
  const http = obs.httpStatuses.find((h) => h.status === 429 || h.status === 403);
  if (login || reasoned || http || obs.captcha) {
    const parts: string[] = [];
    if (login) parts.push(`${login.source} LOGIN_REQUIRED: ${login.reason ?? "no reason"}`);
    else if (reasoned) parts.push(`${reasoned.source} ${reasoned.status}: ${reasoned.reason}`);
    if (http) parts.push(`HTTP ${http.status} on ${http.path}`);
    if (obs.captcha) parts.push("captcha page");
    return { result: "blocked", detail: sanitizeDetail(parts.join("; ")) };
  }
  const gone = obs.playability.find(
    (p) => (p.status === "ERROR" || p.status === "UNPLAYABLE") && p.reason && UNAVAILABLE_REASON.test(p.reason),
  );
  if (gone) return { result: "unavailable", detail: sanitizeDetail(`${gone.source} ${gone.status}: ${gone.reason}`) };

  if (err instanceof YoutubeTranscriptNotAvailableLanguageError) {
    const seen = obs.trackLanguages?.join(",") || "none";
    return { result: "no_captions", detail: sanitizeDetail(`no ${video.lang} track, languages seen: ${seen}; suspect`) };
  }
  if (err instanceof YoutubeTranscriptDisabledError) {
    const seen = obs.trackLanguages?.join(",") || "none";
    return { result: "no_captions", detail: sanitizeDetail(`no caption tracks (languages seen: ${seen}); suspect`) };
  }
  if (err instanceof YoutubeTranscriptVideoUnavailableError) {
    const w = obs.lastWatch;
    return {
      result: "error",
      detail: sanitizeDetail(`watch page without player response (status=${w?.status ?? "n/a"}, host=${w?.host ?? "n/a"})`),
    };
  }
  if (obs.timedOut) return { result: "error", detail: "timeout: request exceeded the per-request limit" };
  return { result: "error", detail: sanitizeDetail(errorDetail(err)) };
}

/** `fetch failed` hides the reason in `cause`; append its code or message so a proxy failure reads as one. */
function errorDetail(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = (err as { cause?: unknown }).cause;
  if (cause && typeof cause === "object") {
    const c = cause as { code?: unknown; message?: unknown };
    const why = typeof c.code === "string" && c.code ? c.code : typeof c.message === "string" ? c.message : "";
    if (why) return `${err.message}: ${why}`;
  }
  return err.message;
}

/** What InnerTube did before the watch page answered, or undefined when InnerTube itself succeeded. */
function innertubeFailure(obs: Observation): string | undefined {
  if (!obs.lastWatch) return undefined;
  const player = obs.playability.find((p) => p.source === "player");
  if (player && player.status !== "OK") return player.status;
  const http = obs.httpStatuses.find((h) => h.path === "/youtubei/v1/player" && (h.status < 200 || h.status > 299));
  if (http) return String(http.status);
  if (!obs.httpStatuses.some((h) => h.path === "/youtubei/v1/player")) return "no response";
  return undefined;
}

export async function probePrimary(video: ProbeVideo, deps: PrimaryDeps): Promise<ProbeResult> {
  const started = deps.now();
  const obs: Observation = { playability: [], httpStatuses: [], captcha: false, trackLanguages: undefined, timedOut: false };
  const observed = observingFetch(deps.fetch, deps.timeoutMs ?? DEFAULT_TIMEOUT_MS, obs);
  try {
    const segments = await YoutubeTranscript.fetchTranscript(video.id, { lang: video.lang, fetch: observed });
    const chars = segments.reduce((sum, s) => sum + s.text.length, 0);
    if (chars === 0) return { result: "error", ms: deps.now() - started, detail: "empty transcript" };
    const failure = innertubeFailure(obs);
    return {
      result: "ok",
      ms: deps.now() - started,
      chars,
      ...(failure ? { detail: `innertube ${failure}; path=watch` } : {}),
    };
  } catch (err) {
    return { ...classify(err, obs, video), ms: deps.now() - started };
  }
}
