import { spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseVtt, renderLines } from "./text";
import {
  sanitizeDetail,
  type MechanismResult,
  type ProbeResult,
  type ProbeVideo,
  type TranscriptStatus,
} from "./types";

export interface YtDlpOutcome {
  code: number | null;
  /** Signal that ended the process, when it did not exit by itself. */
  signal?: string | null;
  /** stderr and stdout together: yt-dlp prints `[info] There are no subtitles…` on stdout. */
  stderr: string;
  timedOut: boolean;
  spawnError?: string;
}

export interface FallbackDeps {
  runYtDlp: (args: string[], opts: { timeoutMs: number }) => Promise<YtDlpOutcome>;
  mkdtemp: () => Promise<string>;
  rm: (dir: string) => Promise<void>;
  readDir: (dir: string) => Promise<string[]>;
  readFile: (path: string) => Promise<string>;
  now: () => number;
}

const KILL_AFTER_MS = 90_000;
const AGE_GATE = /Sign in to confirm your age|age-restricted|inappropriate for some users/i;
const BLOCKED = /Sign in to confirm|not a bot|HTTP Error 429|HTTP Error 403/i;
/** A session-level rate limit; yt-dlp words it "Video unavailable … try again later", so it is tested before UNAVAILABLE. */
const RATE_LIMITED = /try again later|rate-limited by YouTube/i;
const UNAVAILABLE = /This video is unavailable|Video unavailable|Private video/;
const NO_SUBS = /There are no subtitles for the requested languages/;

/** Cue text of a WebVTT file: header, cue timings and inline tags removed. */
export function vttText(vtt: string): string {
  return vtt
    .split("\n")
    .filter((line) => !/^(WEBVTT|Kind:|Language:)/.test(line) && !line.includes("-->"))
    .map((line) => line.replace(/<[^>]*>/g, "").trim())
    .filter(Boolean)
    .join("\n");
}

function lastErrorLine(stderr: string): string | undefined {
  return stderr
    .split("\n")
    .reverse()
    .find((l) => l.startsWith("ERROR:"));
}

/** First stderr line (ERROR or WARNING) matching `re`: the evidence for a blocked or age-gated verdict. */
function firstMatchingLine(stderr: string, re: RegExp): string | undefined {
  return stderr.split("\n").find((l) => re.test(l));
}

function lastDiagnosticLine(stderr: string): string | undefined {
  return stderr
    .split("\n")
    .reverse()
    .find((l) => l.startsWith("ERROR:") || l.startsWith("WARNING:"));
}

function ytDlpArgs(id: string, langs: string, dir: string): string[] {
  return [
    "--skip-download",
    "--write-subs",
    "--write-auto-subs",
    "--sub-langs",
    langs,
    "--sub-format",
    "vtt",
    "--no-progress",
    "--no-playlist",
    "--ignore-no-formats-error",
    "--socket-timeout",
    "15",
    "-P",
    dir,
    "-o",
    "%(id)s.%(ext)s",
    `https://www.youtube.com/watch?v=${id}`,
  ];
}

/** The status of a run that produced no usable subtitle text; the age gate is tested before the bot wall. */
function classifyFailure(
  outcome: YtDlpOutcome,
  files: string[],
): { status: Exclude<TranscriptStatus, "ok">; detail: string } {
  const timeoutNote = `timeout after ${KILL_AFTER_MS} ms`;
  const blockedDetail = () => {
    const base =
      firstMatchingLine(outcome.stderr, new RegExp(`${AGE_GATE.source}|${BLOCKED.source}|${RATE_LIMITED.source}`, "i")) ??
      lastErrorLine(outcome.stderr) ??
      "blocked by YouTube";
    return sanitizeDetail(outcome.timedOut ? `${base}; ${timeoutNote}` : base);
  };
  if (AGE_GATE.test(outcome.stderr)) return { status: "age_restricted", detail: blockedDetail() };
  if (BLOCKED.test(outcome.stderr) || RATE_LIMITED.test(outcome.stderr)) return { status: "blocked", detail: blockedDetail() };
  if (outcome.timedOut) {
    const last = lastDiagnosticLine(outcome.stderr);
    return { status: "error", detail: sanitizeDetail(last ? `${last}; ${timeoutNote}` : timeoutNote) };
  }
  if (UNAVAILABLE.test(outcome.stderr)) return { status: "unavailable", detail: "video unavailable" };
  if (files.length > 0 || (outcome.code === 0 && NO_SUBS.test(outcome.stderr))) {
    return {
      status: "no_captions",
      detail: files.length > 0 ? "subtitle file without cue text" : "no subtitles for the requested languages",
    };
  }
  const how = outcome.signal ? `signal ${outcome.signal}` : `exit ${outcome.code}`;
  return { status: "error", detail: sanitizeDetail(lastErrorLine(outcome.stderr) ?? how) };
}

export async function probeFallback(video: ProbeVideo, deps: FallbackDeps): Promise<ProbeResult> {
  const started = deps.now();
  const elapsed = () => deps.now() - started;
  let dir: string | undefined;
  try {
    dir = await deps.mkdtemp();
    const outcome = await deps.runYtDlp(ytDlpArgs(video.id, `${video.lang},${video.lang}-orig`, dir), {
      timeoutMs: KILL_AFTER_MS,
    });
    if (outcome.spawnError) {
      return { result: "error", ms: elapsed(), detail: sanitizeDetail(`yt-dlp could not start: ${outcome.spawnError}`) };
    }

    const files = (await deps.readDir(dir)).filter((f) => f.endsWith(".vtt"));
    let best: { text: string; bytes: number } | undefined;
    for (const f of files) {
      const raw = await deps.readFile(join(dir, f));
      const text = vttText(raw);
      if (text && (!best || text.length > best.text.length)) best = { text, bytes: Buffer.byteLength(raw) };
    }
    if (best) return { result: "ok", ms: elapsed(), chars: best.text.length, bytes: best.bytes };

    const failure = classifyFailure(outcome, files);
    return {
      result: failure.status === "age_restricted" ? "blocked" : failure.status,
      ms: elapsed(),
      detail: failure.detail,
    };
  } catch (err) {
    return { result: "error", ms: elapsed(), detail: sanitizeDetail(err instanceof Error ? err.message : String(err)) };
  } finally {
    if (dir) await deps.rm(dir).catch(() => undefined);
  }
}

/** Language of `<id>.<lang>[-orig].vtt`; yt-dlp names the file after the track it wrote. */
function languageOfFile(file: string): string | undefined {
  const m = /\.([^.]+)\.vtt$/.exec(file);
  return m ? m[1].replace(/-orig$/, "") : undefined;
}

/** Production run: the same yt-dlp call as the probe, but the text is kept (de-duplicated, timestamped). */
export async function fetchFallback(
  req: { id: string; lang: string | null },
  deps: FallbackDeps,
): Promise<MechanismResult> {
  const started = deps.now();
  const elapsed = () => deps.now() - started;
  const langs = req.lang ? `${req.lang},${req.lang}-orig` : ".*-orig";
  const base = req.lang ? { language: req.lang } : {};
  let dir: string | undefined;
  try {
    dir = await deps.mkdtemp();
    const outcome = await deps.runYtDlp(ytDlpArgs(req.id, langs, dir), { timeoutMs: KILL_AFTER_MS });
    if (outcome.spawnError) {
      return { ...base, status: "error", ms: elapsed(), detail: sanitizeDetail(`yt-dlp could not start: ${outcome.spawnError}`) };
    }
    const files = (await deps.readDir(dir)).filter((f) => f.endsWith(".vtt"));
    let best: { text: string; language?: string } | undefined;
    for (const f of files) {
      const text = renderLines(parseVtt(await deps.readFile(join(dir, f))));
      if (text && (!best || text.length > best.text.length)) best = { text, language: languageOfFile(f) };
    }
    if (best) {
      const language = best.language ?? req.lang ?? undefined;
      return {
        status: "ok",
        mechanism: "fallback",
        ms: elapsed(),
        text: best.text,
        chars: best.text.length,
        ...(language ? { language } : {}),
      };
    }
    return { ...base, ...classifyFailure(outcome, files), ms: elapsed() };
  } catch (err) {
    return { ...base, status: "error", ms: elapsed(), detail: sanitizeDetail(err instanceof Error ? err.message : String(err)) };
  } finally {
    if (dir) await deps.rm(dir).catch(() => undefined);
  }
}

/** Runs yt-dlp with an argv array and no shell; SIGKILL at `timeoutMs`. */
export function defaultRunYtDlp(args: string[], opts: { timeoutMs: number }): Promise<YtDlpOutcome> {
  return new Promise((resolve) => {
    let stderr = "";
    let timedOut = false;
    const child = spawn("yt-dlp", args, { stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, opts.timeoutMs);
    const collect = (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-20_000);
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ code: null, stderr, timedOut, spawnError: err.message });
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ code, signal, stderr, timedOut });
    });
  });
}

export function defaultFallbackDeps(): FallbackDeps {
  return {
    runYtDlp: defaultRunYtDlp,
    mkdtemp: () => mkdtemp(join(tmpdir(), "ad-probe-")),
    rm: (dir) => rm(dir, { recursive: true, force: true }),
    readDir: (dir) => readdir(dir),
    readFile: (path) => readFile(path, "utf8"),
    now: () => Date.now(),
  };
}
