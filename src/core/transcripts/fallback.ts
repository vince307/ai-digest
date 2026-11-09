import { spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sanitizeDetail, type ProbeResult, type ProbeVideo } from "./types";

export interface YtDlpOutcome {
  code: number | null;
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
const BLOCKED = /Sign in to confirm|not a bot|HTTP Error 429|HTTP Error 403/i;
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

function lastDiagnosticLine(stderr: string): string | undefined {
  return stderr
    .split("\n")
    .reverse()
    .find((l) => l.startsWith("ERROR:") || l.startsWith("WARNING:"));
}

export async function probeFallback(video: ProbeVideo, deps: FallbackDeps): Promise<ProbeResult> {
  const started = deps.now();
  const elapsed = () => deps.now() - started;
  let dir: string | undefined;
  try {
    dir = await deps.mkdtemp();
    const outcome = await deps.runYtDlp(
      [
        "--skip-download",
        "--write-subs",
        "--write-auto-subs",
        "--sub-langs",
        `${video.lang},${video.lang}-orig`,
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
        `https://www.youtube.com/watch?v=${video.id}`,
      ],
      { timeoutMs: KILL_AFTER_MS },
    );
    if (outcome.spawnError) {
      return { result: "error", ms: elapsed(), detail: sanitizeDetail(`yt-dlp could not start: ${outcome.spawnError}`) };
    }
    const timeoutNote = `timeout after ${KILL_AFTER_MS} ms`;

    const files = (await deps.readDir(dir)).filter((f) => f.endsWith(".vtt"));
    let best: { text: string; bytes: number } | undefined;
    for (const f of files) {
      const raw = await deps.readFile(join(dir, f));
      const text = vttText(raw);
      if (text && (!best || text.length > best.text.length)) best = { text, bytes: Buffer.byteLength(raw) };
    }
    if (best) return { result: "ok", ms: elapsed(), chars: best.text.length, bytes: best.bytes };

    if (BLOCKED.test(outcome.stderr)) {
      const base = lastErrorLine(outcome.stderr) ?? "blocked by YouTube";
      return {
        result: "blocked",
        ms: elapsed(),
        detail: sanitizeDetail(outcome.timedOut ? `${base}; ${timeoutNote}` : base),
      };
    }
    if (outcome.timedOut) {
      const last = lastDiagnosticLine(outcome.stderr);
      return { result: "error", ms: elapsed(), detail: sanitizeDetail(last ? `${last}; ${timeoutNote}` : timeoutNote) };
    }
    if (UNAVAILABLE.test(outcome.stderr)) {
      return { result: "unavailable", ms: elapsed(), detail: "video unavailable" };
    }
    if (files.length > 0 || (outcome.code === 0 && NO_SUBS.test(outcome.stderr))) {
      return { result: "no_captions", ms: elapsed(), detail: files.length > 0 ? "subtitle file without cue text" : "no subtitles for the requested languages" };
    }
    return {
      result: "error",
      ms: elapsed(),
      detail: sanitizeDetail(lastErrorLine(outcome.stderr) ?? `exit ${outcome.code}`),
    };
  } catch (err) {
    return { result: "error", ms: elapsed(), detail: sanitizeDetail(err instanceof Error ? err.message : String(err)) };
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
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stderr, timedOut });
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
