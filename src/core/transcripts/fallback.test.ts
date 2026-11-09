import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { probeFallback, vttText, type FallbackDeps, type YtDlpOutcome } from "./fallback";
import { STDERR_HTTP_429, STDERR_SIGN_IN } from "./doc-shaped-samples";

const rec = (name: string) => readFileSync(new URL(`./recordings/${name}`, import.meta.url), "utf8");
const EN = { id: "jNQXAC9IVRw", lang: "en" } as const;
const DIR = "/tmp/probe-x";

function harness(outcome: Partial<YtDlpOutcome>, files: Record<string, string> = {}, opts: { throwRunner?: boolean } = {}) {
  const calls: { args: string[]; timeoutMs: number }[] = [];
  const removed: string[] = [];
  const disk = new Map<string, string>();
  const d: FallbackDeps = {
    runYtDlp: async (args, o) => {
      calls.push({ args, timeoutMs: o.timeoutMs });
      if (opts.throwRunner) throw new Error("runner exploded");
      for (const [name, text] of Object.entries(files)) disk.set(`${DIR}/${name}`, text);
      return { code: 0, stderr: "", timedOut: false, ...outcome };
    },
    mkdtemp: async () => DIR,
    rm: async (dir) => {
      removed.push(dir);
    },
    readDir: async (dir) => [...disk.keys()].filter((p) => p.startsWith(`${dir}/`)).map((p) => p.slice(dir.length + 1)),
    readFile: async (p) => disk.get(p) ?? "",
    now: () => 0,
  };
  return { d, calls, removed };
}

describe("probeFallback", () => {
  it("a written VTT with cue text and exit 0 -> ok with chars, bytes and the exact argv", async () => {
    const vtt = rec("ytdlp-ok-en.vtt");
    const h = harness({ stderr: rec("ytdlp-ok.log.txt") }, { "jNQXAC9IVRw.en.vtt": vtt });
    const res = await probeFallback(EN, h.d);
    expect(res.result).toBe("ok");
    expect(res.chars).toBeGreaterThan(0);
    expect(res.bytes).toBe(Buffer.byteLength(vtt));
    expect(h.calls[0].args).toEqual([
      "--skip-download",
      "--write-subs",
      "--write-auto-subs",
      "--sub-langs",
      "en,en-orig",
      "--sub-format",
      "vtt",
      "--no-progress",
      "--no-playlist",
      "--ignore-no-formats-error",
      "--socket-timeout",
      "15",
      "-P",
      DIR,
      "-o",
      "%(id)s.%(ext)s",
      "https://www.youtube.com/watch?v=jNQXAC9IVRw",
    ]);
  });

  it("exit 0 with 'no subtitles for the requested languages' and no file -> no_captions", async () => {
    const res = await probeFallback(EN, harness({ stderr: rec("ytdlp-nosubs.log.txt") }).d);
    expect(res.result).toBe("no_captions");
  });

  it("an unavailable video (recorded stderr, exit 0 under --ignore-no-formats-error) -> unavailable", async () => {
    const res = await probeFallback(EN, harness({ stderr: rec("ytdlp-unavailable.log.txt") }).d);
    expect(res.result).toBe("unavailable");
  });

  it("'Sign in to confirm you are not a bot' -> blocked", async () => {
    const res = await probeFallback(EN, harness({ code: 1, stderr: STDERR_SIGN_IN }).d);
    expect(res.result).toBe("blocked");
  });

  it("'HTTP Error 429' -> blocked", async () => {
    const res = await probeFallback(EN, harness({ code: 1, stderr: STDERR_HTTP_429 }).d);
    expect(res.result).toBe("blocked");
  });

  it("a plain timeout -> error with the timeout and the last ERROR/WARNING line", async () => {
    const bare = await probeFallback(EN, harness({ code: null, timedOut: true }).d);
    expect(bare.result).toBe("error");
    expect(bare.detail).toBe("timeout after 90000 ms");
    const noisy = await probeFallback(
      EN,
      harness({ code: null, timedOut: true, stderr: "[youtube] x: Downloading webpage\nWARNING: slow network\n" }).d,
    );
    expect(noisy.result).toBe("error");
    expect(noisy.detail).toBe("WARNING: slow network; timeout after 90000 ms");
  });

  it("a timed out run whose stderr says HTTP Error 429 -> blocked, detail ends with the timeout", async () => {
    const res = await probeFallback(EN, harness({ code: null, timedOut: true, stderr: STDERR_HTTP_429 }).d);
    expect(res.result).toBe("blocked");
    expect(res.detail).toMatch(/; timeout after 90000 ms$/);
  });

  it("a proxy that refuses the tunnel (403) -> error, never blocked", async () => {
    const stderr = "ERROR: Unable to connect to proxy: Tunnel connection failed: 403 Forbidden\n";
    const res = await probeFallback(EN, harness({ code: 1, stderr }).d);
    expect(res.result).toBe("error");
    expect(res.detail).toContain("Tunnel connection failed: 403 Forbidden");
  });

  it("yt-dlp missing (ENOENT) -> error naming yt-dlp", async () => {
    const res = await probeFallback(EN, harness({ code: null, spawnError: "spawn yt-dlp ENOENT" }).d);
    expect(res.result).toBe("error");
    expect(res.detail).toContain("yt-dlp");
  });

  it("a VTT without cue text -> no_captions", async () => {
    const empty = "WEBVTT\nKind: captions\nLanguage: en\n\n00:00:01.000 --> 00:00:02.000\n \n";
    const res = await probeFallback(EN, harness({}, { "jNQXAC9IVRw.en.vtt": empty }).d);
    expect(res.result).toBe("no_captions");
  });

  it("removes the temp dir also when the runner throws", async () => {
    const h = harness({}, {}, { throwRunner: true });
    const res = await probeFallback(EN, h.d);
    expect(res.result).toBe("error");
    expect(h.removed).toEqual([DIR]);
  });
});

describe("vttText", () => {
  it("strips the header, cue timings and inline timing tags", () => {
    const vtt = [
      "WEBVTT",
      "Kind: captions",
      "Language: pl",
      "",
      "00:00:28.519 --> 00:00:30.950 align:start position:0%",
      " ",
      "Cześć<00:00:28.800><c> i</c><00:00:28.920><c> czołem.</c>",
      "",
    ].join("\n");
    expect(vttText(vtt).trim()).toBe("Cześć i czołem.");
  });
});
