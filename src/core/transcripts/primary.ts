import {
  YoutubeTranscript,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptNotAvailableLanguageError,
  YoutubeTranscriptVideoUnavailableError,
} from "youtube-transcript";
import { causeChain } from "../fatal";
import { formatTimestamp, pickTrack, type CaptionTrack } from "./text";
import { sanitizeDetail, type MechanismResult, type ProbeResult, type ProbeVideo, type TranscriptStatus } from "./types";

export interface PrimaryDeps {
  fetch: typeof fetch;
  now: () => number;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const AGE_REASON = /confirm your age|age-restricted|inappropriate for some users/i;
/** The library's own srv3 test (`parseTranscriptXml` tries it first); anything else is read as classic seconds. */
const SRV3_BODY = /<p\s+t="\d+"\s+d="\d+"/;
const BLOCK_REASON = /confirm you|not a bot|sign in/i;
const UNAVAILABLE_REASON = /unavailable|private/i;
const INLINE_PLAYABILITY = /"playabilityStatus":\s*\{\s*"status":\s*"([A-Z_]+)"(?:\s*,\s*"reason":\s*"([^"]*)")?/;

interface Observation {
  /** Playability seen in an InnerTube answer or an inline watch-page player response. */
  playability: { status: string; reason?: string; source: string }[];
  httpStatuses: { status: number; path: string }[];
  captcha: boolean;
  trackLanguages: string[] | undefined;
  /** Tracks of the InnerTube answer. */
  tracks: CaptionTrack[] | undefined;
  /** Tracks of the inline player response in a watch page (kept apart: the probe's detail reads `trackLanguages`). */
  watchTracks: CaptionTrack[] | undefined;
  /** Body of the last timedtext response. */
  lastTimedtext?: string;
  timedOut: boolean;
  /** Paths (in order) and limit of the requests that hit the per-request timeout. */
  timeout?: { paths: string[]; ms: number };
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
      if (timeout.aborted) {
        obs.timedOut = true;
        obs.timeout = { paths: [...(obs.timeout?.paths ?? []), url.pathname], ms: timeoutMs };
      }
      throw err;
    }
    obs.httpStatuses.push({ status: res.status, path: url.pathname });
    try {
      if (url.pathname === "/youtubei/v1/player") {
        const body = (await res.clone().json()) as {
          playabilityStatus?: { status?: string; reason?: string };
          captions?: { playerCaptionsTracklistRenderer?: TracklistRenderer };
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
        obs.tracks = captionTracks(body.captions?.playerCaptionsTracklistRenderer) ?? [];
      } else if (url.pathname === "/watch") {
        const html = await res.clone().text();
        obs.lastWatch = { status: res.status, host: requestHost(res, url) };
        if (html.includes('class="g-recaptcha"')) obs.captcha = true;
        const m = INLINE_PLAYABILITY.exec(html);
        if (m) obs.playability.push({ status: m[1], reason: m[2], source: "watch page" });
        obs.watchTracks = inlineTracks(html);
      } else if (url.pathname === "/api/timedtext") {
        obs.lastTimedtext = await res.clone().text();
      }
    } catch {
      // The body was not what we expected; the library gets the original response and classifies the rest.
    }
    return res;
  }) as typeof fetch;
}

interface TracklistRenderer {
  captionTracks?: { languageCode?: string; kind?: string }[];
  audioTracks?: { captionTrackIndices?: number[] }[];
  defaultAudioTrackIndex?: number;
}

/** Caption tracks of a player answer; the default audio track's first caption is flagged `defaultAudio`. */
function captionTracks(renderer: TracklistRenderer | undefined): CaptionTrack[] | undefined {
  const tracks = renderer?.captionTracks;
  if (!Array.isArray(tracks)) return undefined;
  const audio = renderer?.audioTracks?.[renderer.defaultAudioTrackIndex ?? -1];
  const original = audio?.captionTrackIndices?.[0];
  return tracks.map((t, i) => ({
    languageCode: t.languageCode ?? "?",
    kind: t.kind,
    ...(i === original ? { defaultAudio: true } : {}),
  }));
}

/** `captionTracks` of the inline `ytInitialPlayerResponse` (same brace walk as the library), if any. */
function inlineTracks(html: string): CaptionTrack[] | undefined {
  const token = "var ytInitialPlayerResponse = ";
  const at = html.indexOf(token);
  if (at === -1) return undefined;
  const from = at + token.length;
  let depth = 0;
  for (let i = from; i < html.length; i++) {
    if (html[i] === "{") depth++;
    else if (html[i] === "}" && --depth === 0) {
      try {
        const player = JSON.parse(html.slice(from, i + 1)) as {
          captions?: { playerCaptionsTracklistRenderer?: TracklistRenderer };
        };
        return captionTracks(player.captions?.playerCaptionsTracklistRenderer);
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function requestHost(res: Response, fallback: URL): string {
  try {
    return new URL(res.url || fallback.href).host;
  } catch {
    return fallback.host;
  }
}

function classify(err: unknown, obs: Observation, lang: string): { status: Exclude<TranscriptStatus, "ok">; detail: string } {
  const login = obs.playability.find((p) => p.status === "LOGIN_REQUIRED");
  const reasoned = obs.playability.find((p) => p.reason && BLOCK_REASON.test(p.reason));
  const http = obs.httpStatuses.find((h) => h.status === 429 || h.status === 403);
  const aged = obs.playability.find((p) => p.reason && AGE_REASON.test(p.reason));
  if (login || reasoned || http || obs.captcha || aged) {
    const parts: string[] = [];
    if (login) parts.push(`${login.source} LOGIN_REQUIRED: ${login.reason ?? "no reason"}`);
    else if (aged) parts.push(`${aged.source} ${aged.status}: ${aged.reason}`);
    else if (reasoned) parts.push(`${reasoned.source} ${reasoned.status}: ${reasoned.reason}`);
    if (http) parts.push(`HTTP ${http.status} on ${http.path}`);
    if (obs.captcha) parts.push("captcha page");
    // The age gate is tested before the bot wall: its reason also says "Sign in".
    return { status: aged ? "age_restricted" : "blocked", detail: sanitizeDetail(parts.join("; ")) };
  }
  const gone = obs.playability.find(
    (p) => (p.status === "ERROR" || p.status === "UNPLAYABLE") && p.reason && UNAVAILABLE_REASON.test(p.reason),
  );
  if (gone) return { status: "unavailable", detail: sanitizeDetail(`${gone.source} ${gone.status}: ${gone.reason}`) };

  if (err instanceof YoutubeTranscriptNotAvailableLanguageError) {
    const seen = obs.trackLanguages?.join(",") || "none";
    return { status: "no_captions", detail: sanitizeDetail(`no ${lang} track, languages seen: ${seen}; suspect`) };
  }
  if (err instanceof YoutubeTranscriptDisabledError) {
    const seen = obs.trackLanguages?.join(",") || "none";
    return { status: "no_captions", detail: sanitizeDetail(`no caption tracks (languages seen: ${seen}); suspect`) };
  }
  if (err instanceof YoutubeTranscriptVideoUnavailableError) {
    const w = obs.lastWatch;
    return {
      status: "error",
      detail: sanitizeDetail(`watch page without player response (status=${w?.status ?? "n/a"}, host=${w?.host ?? "n/a"})`),
    };
  }
  if (obs.timedOut) {
    const t = obs.timeout;
    return { status: "error", detail: t ? `timeout after ${t.ms} ms on ${t.paths.join(", ")}` : "timeout: request exceeded the per-request limit" };
  }
  return { status: "error", detail: sanitizeDetail(errorDetail(err)) };
}

const PROXY_FAILURE = /^Proxy response|Unable to connect to proxy/;

/**
 * `fetch failed` hides the reason in `cause`: append the first cause's code or message, then the deepest message
 * when the chain is longer (prefixed `proxy:` for a tunnel failure). The first part stays first so the cap never cuts it.
 */
function errorDetail(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const [, first, ...rest] = causeChain(err);
  if (!first) return err.message;
  const why = first.code ?? first.message;
  const deepest = rest.at(-1);
  const head = why ? `${err.message}: ${why}` : err.message;
  if (deepest?.message) return `${head}; ${PROXY_FAILURE.test(deepest.message) ? "proxy: " : ""}${deepest.message}`;
  return PROXY_FAILURE.test(first.message) ? `${err.message}: proxy: ${first.message}` : head;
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
  const obs: Observation = { playability: [], httpStatuses: [], captcha: false, trackLanguages: undefined, tracks: undefined, watchTracks: undefined, timedOut: false };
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
    const { status, detail } = classify(err, obs, video.lang);
    return { result: status === "age_restricted" ? "blocked" : status, detail, ms: deps.now() - started };
  }
}

function newObservation(): Observation {
  return { playability: [], httpStatuses: [], captcha: false, trackLanguages: undefined, tracks: undefined, watchTracks: undefined, timedOut: false };
}

/**
 * Production run: transcript text, with the track chosen by `pickTrack`. The first library call has no `lang`
 * (the library takes `captionTracks[0]`); a second call with the picked track's exact code only when it differs.
 */
export async function fetchPrimary(
  req: { id: string; audioLanguage: string | null },
  deps: PrimaryDeps,
): Promise<MechanismResult> {
  const started = deps.now();
  const obs = newObservation();
  const observed = observingFetch(deps.fetch, deps.timeoutMs ?? DEFAULT_TIMEOUT_MS, obs);
  const ms = () => deps.now() - started;
  let language: string | undefined;
  try {
    let segments = await YoutubeTranscript.fetchTranscript(req.id, { fetch: observed });
    const tracks = obs.tracks && obs.tracks.length > 0 ? obs.tracks : obs.watchTracks;
    const picked = tracks ? pickTrack(tracks, req.audioLanguage) : undefined;
    language = picked?.languageCode;
    if (picked && picked.languageCode !== tracks![0].languageCode) {
      segments = await YoutubeTranscript.fetchTranscript(req.id, { lang: picked.languageCode, fetch: observed });
    }
    const srv3 = SRV3_BODY.test(obs.lastTimedtext ?? "");
    const lines = segments.map((s) => `[${formatTimestamp(srv3 ? s.offset / 1000 : s.offset)}] ${s.text}`);
    const text = lines.join("\n");
    if (segments.reduce((sum, s) => sum + s.text.length, 0) === 0) {
      return { status: "error", ms: ms(), ...(language ? { language } : {}), detail: "empty transcript" };
    }
    language ??= segments[0]?.lang;
    const kindOf = picked && tracks ? tracks.find((t) => t.languageCode === picked.languageCode)?.kind : undefined;
    const failure = innertubeFailure(obs);
    return {
      status: "ok",
      mechanism: "primary",
      ms: ms(),
      text,
      chars: text.length,
      ...(language ? { language } : {}),
      ...(picked ? { trackKind: kindOf === "asr" ? ("asr" as const) : ("manual" as const) } : {}),
      ...(failure ? { detail: `innertube ${failure}; path=watch` } : {}),
    };
  } catch (err) {
    return { ...classify(err, obs, language ?? req.audioLanguage ?? "any"), ms: ms(), ...(language ? { language } : {}) };
  }
}
