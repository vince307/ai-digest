import { fetchFallback } from "./fallback";
import { STDERR_AGE_GATE, STDERR_RATE_LIMITED, rollingVtt } from "./doc-shaped-samples";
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

describe("fetchFallback", () => {
  const PLV = { id: "eifcDbiHfFw", lang: "pl" };

  it("argv asks for <lang>,<lang>-orig, or .*-orig without a language", async () => {
    const withLang = harness({});
    await fetchFallback(PLV, withLang.d);
    expect(withLang.calls[0].args[withLang.calls[0].args.indexOf("--sub-langs") + 1]).toBe("pl,pl-orig");
    const without = harness({});
    await fetchFallback({ id: "x", lang: null }, without.d);
    expect(without.calls[0].args[without.calls[0].args.indexOf("--sub-langs") + 1]).toBe(".*-orig");
  });

  it("the recorded rolling VTT -> ok, de-duplicated timestamped text, language from the file name", async () => {
    const vtt = rec("ytdlp-ok-pl.vtt");
    const res = await fetchFallback(PLV, harness({}, { "eifcDbiHfFw.pl-orig.vtt": vtt }).d);
    expect(res.status).toBe("ok");
    expect(res.mechanism).toBe("fallback");
    expect(res.language).toBe("pl");
    expect(res.text).toMatch(/^\[00:28\] /);
    expect(res.chars).toBe(res.text!.length);
  });

  it("a rolling VTT with distinct words keeps every line once", async () => {
    const res = await fetchFallback(PLV, harness({}, { "x.pl.vtt": rollingVtt() }).d);
    expect(res.text).toBe("[00:01] alfa beta\n[00:03] gamma delta\n[00:05] epsilon");
  });

  it("the age gate on stderr -> age_restricted; the bot wall -> blocked", async () => {
    expect((await fetchFallback(PLV, harness({ code: 1, stderr: STDERR_AGE_GATE }).d)).status).toBe("age_restricted");
    expect((await fetchFallback(PLV, harness({ code: 1, stderr: STDERR_SIGN_IN }).d)).status).toBe("blocked");
  });

  it("the session rate limit ('try again later') -> blocked, not unavailable (TR-1)", async () => {
    const res = await fetchFallback(PLV, harness({ code: 0, stderr: STDERR_RATE_LIMITED }).d);
    expect(res.status).toBe("blocked");
    expect(res.detail).toContain("try again later");
    expect((await fetchFallback(PLV, harness({ code: 1, stderr: STDERR_SIGN_IN }).d)).status).toBe("blocked");
  });

  it("a block whose only matching line is a WARNING: names that line (T-5)", async () => {
    const stderr = "WARNING: [youtube] HTTP Error 403: Forbidden. Retrying\nERROR: unable to download video data";
    const res = await fetchFallback(PLV, harness({ code: 1, stderr }).d);
    expect(res.status).toBe("blocked");
    expect(res.detail).toContain("HTTP Error 403: Forbidden");
  });

  it("a run ended by a signal names it (P6)", async () => {
    const res = await fetchFallback(PLV, harness({ code: null, signal: "SIGKILL" }).d);
    expect(res.status).toBe("error");
    expect(res.detail).toContain("signal SIGKILL");
  });
});
