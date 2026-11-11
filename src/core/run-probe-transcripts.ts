import { describeError } from "./fatal";
import { defaultFallbackDeps, probeFallback } from "./transcripts/fallback";
import { probePrimary } from "./transcripts/primary";
import { PROBE_VIDEOS } from "./transcripts/probe-videos";
import { sanitizeDetail, type ProbeClass, type ProbeResult, type ProbeVideo } from "./transcripts/types";

export interface ProxyReport {
  state: "none" | "set";
  /** Set when a proxy variable is present but Node would not use it; never contains the value. */
  warning?: string;
}

const PROXY_VARIABLES = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"] as const;

/** Reads only whether a proxy is configured, never the value, so nothing downstream can print it. */
export function proxyReportFromEnv(env: Record<string, string | undefined>, command = "probe-transcripts"): ProxyReport {
  if (!PROXY_VARIABLES.some((name) => (env[name] ?? "") !== "")) return { state: "none" };
  if (env.NODE_USE_ENV_PROXY === "1") return { state: "set" };
  return {
    state: "set",
    warning:
      `${command}: a proxy is set but NODE_USE_ENV_PROXY is not 1: youtube-transcript goes direct`,
  };
}

export interface RunProbeDeps {
  videos: readonly ProbeVideo[];
  proxy: ProxyReport;
  primary: (video: ProbeVideo) => Promise<ProbeResult>;
  fallback: (video: ProbeVideo) => Promise<ProbeResult>;
  sleep: (ms: number) => Promise<void>;
  out: (line: string) => void;
  err: (line: string) => void;
}

const PAUSE_MS = 2000;
const CLASSES: ProbeClass[] = ["ok", "blocked", "no_captions", "unavailable", "error"];
const MECHANISMS = ["youtube-transcript", "yt-dlp"] as const;

export function defaultRunProbeTranscriptsDeps(): RunProbeDeps {
  const fallbackDeps = defaultFallbackDeps();
  return {
    videos: PROBE_VIDEOS,
    proxy: proxyReportFromEnv(process.env),
    primary: (video) => probePrimary(video, { fetch, now: () => Date.now() }),
    fallback: (video) => probeFallback(video, fallbackDeps),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

function row(video: ProbeVideo, mechanism: string, r: ProbeResult): string {
  let line = `video=${video.id} lang=${video.lang} mechanism=${mechanism} result=${r.result} ms=${r.ms}`;
  if (r.chars !== undefined) line += ` chars=${r.chars}`;
  if (r.bytes !== undefined) line += ` bytes=${r.bytes}`;
  if (r.detail) line += ` detail="${sanitizeDetail(r.detail)}"`;
  return line;
}

async function guarded(call: () => Promise<ProbeResult>): Promise<ProbeResult> {
  const started = Date.now();
  try {
    return await call();
  } catch (err) {
    return {
      result: "error",
      ms: Date.now() - started,
      detail: describeError(err),
    };
  }
}

/** Exit codes: 0 every pair ok, 1 the probe ran and some pair is not ok, 2 usage (an argument was passed). */
export async function runProbeTranscripts(deps: RunProbeDeps, args: string[]): Promise<number> {
  if (args.length > 0) {
    deps.err("probe-transcripts takes no arguments: the videos are fixed in the repo");
    return 2;
  }
  deps.out(`probe-transcripts: ${deps.videos.length} videos x ${MECHANISMS.length} mechanisms proxy=${deps.proxy.state}`);
  if (deps.proxy.warning) deps.err(deps.proxy.warning);
  const counts = new Map<string, Record<ProbeClass, number>>(
    MECHANISMS.map((m) => [m, Object.fromEntries(CLASSES.map((c) => [c, 0])) as Record<ProbeClass, number>]),
  );
  let allOk = true;
  for (const [i, video] of deps.videos.entries()) {
    if (i > 0) await deps.sleep(PAUSE_MS);
    const calls = [deps.primary, deps.fallback] as const;
    for (const [j, call] of calls.entries()) {
      const r = await guarded(() => call(video));
      deps.out(row(video, MECHANISMS[j], r));
      counts.get(MECHANISMS[j])![r.result] += 1;
      if (r.result !== "ok") allOk = false;
    }
  }
  for (const m of MECHANISMS) {
    const c = counts.get(m)!;
    deps.out(
      `summary mechanism=${m} ${CLASSES.map((k) => `${k}=${c[k]}`).join(" ")} of=${deps.videos.length}`,
    );
  }
  return allOk ? 0 : 1;
}
