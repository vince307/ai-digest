import { describe, expect, it } from "vitest";
import { proxyReportFromEnv, runProbeTranscripts, type RunProbeDeps } from "./run-probe-transcripts";
import { PROBE_VIDEOS } from "./transcripts/probe-videos";
import { sanitizeDetail, type ProbeResult, type ProbeVideo } from "./transcripts/types";

const ok = (extra: Partial<ProbeResult> = {}): ProbeResult => ({ result: "ok", ms: 7, chars: 100, ...extra });

function harness(over: Partial<RunProbeDeps> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const sleeps: number[] = [];
  const probed: string[] = [];
  const deps: RunProbeDeps = {
    videos: PROBE_VIDEOS,
    proxy: { state: "none" },
    primary: async (v: ProbeVideo) => (probed.push(`p:${v.id}`), ok()),
    fallback: async (v: ProbeVideo) => (probed.push(`f:${v.id}`), ok({ bytes: 5 })),
    sleep: async (ms) => {
      sleeps.push(ms);
    },
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    ...over,
  };
  return { deps, out, err, sleeps, probed };
}

describe("runProbeTranscripts", () => {
  it("all ok -> exit 0, header, 8 rows in list order (primary first), 2 summaries", async () => {
    const h = harness();
    expect(await runProbeTranscripts(h.deps, [])).toBe(0);
    expect(h.out[0]).toBe("probe-transcripts: 4 videos x 2 mechanisms proxy=none");
    const rows = h.out.filter((l) => l.startsWith("video="));
    expect(rows).toHaveLength(8);
    expect(rows[0]).toBe(`video=${PROBE_VIDEOS[0].id} lang=${PROBE_VIDEOS[0].lang} mechanism=youtube-transcript result=ok ms=7 chars=100`);
    expect(rows[1]).toContain(`video=${PROBE_VIDEOS[0].id} `);
    expect(rows[1]).toContain("mechanism=yt-dlp result=ok ms=7 chars=100 bytes=5");
    expect(rows[2]).toContain(`video=${PROBE_VIDEOS[1].id} `);
    expect(h.out.filter((l) => l.startsWith("summary "))).toEqual([
      "summary mechanism=youtube-transcript ok=4 blocked=0 no_captions=0 unavailable=0 error=0 of=4",
      "summary mechanism=yt-dlp ok=4 blocked=0 no_captions=0 unavailable=0 error=0 of=4",
    ]);
  });

  it("one blocked pair -> exit 1 and the counts show it", async () => {
    const h = harness({ primary: async (v) => (v.id === PROBE_VIDEOS[2].id ? { result: "blocked", ms: 1 } : ok()) });
    expect(await runProbeTranscripts(h.deps, [])).toBe(1);
    expect(h.out).toContain("summary mechanism=youtube-transcript ok=3 blocked=1 no_captions=0 unavailable=0 error=0 of=4");
  });

  it("a detail with a quote and a newline becomes one quoted line", async () => {
    const h = harness({ primary: async () => ({ result: "error", ms: 1, detail: 'said "no"\nsecond line' }) });
    await runProbeTranscripts(h.deps, []);
    const row = h.out.find((l) => l.startsWith("video="))!;
    expect(row).toContain(`detail="said 'no' second line"`);
    expect(h.out.every((l) => !l.includes("\n"))).toBe(true);
  });

  it("pauses 2000 ms between videos, three times for four videos", async () => {
    const h = harness();
    await runProbeTranscripts(h.deps, []);
    expect(h.sleeps).toEqual([2000, 2000, 2000]);
  });

  it("an adapter that throws becomes an error row and the run continues", async () => {
    const h = harness({
      fallback: async (v) => {
        if (v.id === PROBE_VIDEOS[0].id) throw new Error("kaboom");
        return ok();
      },
    });
    expect(await runProbeTranscripts(h.deps, [])).toBe(1);
    const rows = h.out.filter((l) => l.startsWith("video="));
    expect(rows).toHaveLength(8);
    expect(rows[1]).toContain("result=error");
    expect(rows[1]).toContain("kaboom");
  });

  it("an adapter throwing with a cause code puts the code in the row", async () => {
    const h = harness({
      fallback: async () => {
        throw new TypeError("fetch failed", { cause: { code: "EPIPE" } });
      },
    });
    await runProbeTranscripts(h.deps, []);
    expect(h.out.filter((l) => l.startsWith("video="))[1]).toContain("EPIPE");
  });

  it("PROBE_VIDEOS: 4 unique ids of 11 url-safe chars, languages pl/en", () => {
    expect(PROBE_VIDEOS).toHaveLength(4);
    expect(new Set(PROBE_VIDEOS.map((v) => v.id)).size).toBe(4);
    for (const v of PROBE_VIDEOS) {
      expect(v.id).toMatch(/^[A-Za-z0-9_-]{11}$/);
      expect(["pl", "en"]).toContain(v.lang);
    }
  });

  it("any argument -> usage on err, exit 2, nothing probed", async () => {
    const h = harness();
    expect(await runProbeTranscripts(h.deps, ["eifcDbiHfFw"])).toBe(2);
    expect(h.err.length).toBeGreaterThan(0);
    expect(h.probed).toEqual([]);
    expect(h.out).toEqual([]);
  });
});

describe("proxy reporting", () => {
  it("proxyReportFromEnv: none for an empty env or empty values", () => {
    expect(proxyReportFromEnv({}).state).toBe("none");
    expect(proxyReportFromEnv({ HTTPS_PROXY: "", http_proxy: "" }).state).toBe("none");
  });

  it.each(["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"])("proxyReportFromEnv: %s set -> set", (name) => {
    const r = proxyReportFromEnv({ [name]: "http://u:p@100.64.1.2:8888", NODE_USE_ENV_PROXY: "1" });
    expect(r).toEqual({ state: "set" });
  });

  it("proxyReportFromEnv: the warning names the command that reads it", () => {
    expect(proxyReportFromEnv({ HTTPS_PROXY: "x" }).warning).toMatch(/^probe-transcripts: /);
    expect(proxyReportFromEnv({ HTTPS_PROXY: "x" }, "transcripts").warning).toMatch(/^transcripts: /);
  });

  it("proxyReportFromEnv: set without NODE_USE_ENV_PROXY=1 carries a warning that never holds the value", () => {
    const r = proxyReportFromEnv({ HTTPS_PROXY: "http://u:secret@100.64.1.2:8888" });
    expect(r.state).toBe("set");
    expect(r.warning).toBe(
      "probe-transcripts: a proxy is set but NODE_USE_ENV_PROXY is not 1: youtube-transcript goes direct",
    );
    expect(r.warning).not.toContain("secret");
  });

  it("the header ends with proxy=set and the warning goes to err when the report has one", async () => {
    const h = harness({ proxy: { state: "set", warning: "probe-transcripts: warn" } });
    await runProbeTranscripts(h.deps, []);
    expect(h.out[0]).toBe("probe-transcripts: 4 videos x 2 mechanisms proxy=set");
    expect(h.err).toEqual(["probe-transcripts: warn"]);
  });

  it("sanitizeDetail scrubs userinfo of a URL and keeps host and port", () => {
    const out = sanitizeDetail("Unable to connect via http://u:p@100.64.1.2:8888 now");
    expect(out).toContain("http://***@100.64.1.2:8888");
    expect(out).not.toContain("u:p");
  });
});
