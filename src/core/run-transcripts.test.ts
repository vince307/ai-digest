import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createItemStore, type NewItem } from "./db/items";
import { openDatabase } from "./db/open";
import { createTranscriptStore } from "./db/transcripts";
import { runTranscripts, type RunTranscriptsDeps } from "./run-transcripts";
import { faultyDb } from "./test-fault-db";
import type { MechanismResult } from "./transcripts/types";

const REPO = resolve(__dirname, "../..");
const NOW = new Date("2026-11-10T12:00:00Z");
const V = (n: number) => `vid${String(n).padStart(8, "0")}`;

let dir: string;
let out: string[];
let err: string[];
let sleeps: number[];
let calls: string[];
let primaryAnswers: Map<string, MechanismResult>;
let fallbackAnswers: Map<string, MechanismResult>;
let fallbackReqs: { id: string; lang: string | null }[];

const dbPath = () => join(dir, "data", "ai-digest.db");
const withDb = <T>(fn: (db: ReturnType<typeof openDatabase>) => T): T => {
  const db = openDatabase(dbPath());
  try {
    return fn(db);
  } finally {
    db.close();
  }
};
const addItem = (over: Partial<NewItem> & { id: string }) =>
  withDb((db) =>
    createItemStore(db).insertItem({
      sourceId: "UC1",
      title: `T ${over.id}`,
      url: `https://www.youtube.com/watch?v=${over.id}`,
      publishedAt: "2026-11-01T00:00:00Z",
      seenAt: "2026-11-07T06:00:00Z",
      kind: "video",
      durationSec: 600,
      audioLanguage: null,
      filterStatus: "accepted",
      ...over,
    }),
  );
const stored = (id: string) => withDb((db) => createTranscriptStore(db).get(id));
const res = (status: MechanismResult["status"], over: Partial<MechanismResult> = {}): MechanismResult => ({ status, ms: 1, ...over });
const okText = (mechanism: "primary" | "fallback", language = "pl"): MechanismResult =>
  res("ok", { mechanism, language, text: "[00:01] cześć", chars: 12 });

function deps(over: Partial<RunTranscriptsDeps> = {}): RunTranscriptsDeps {
  return {
    root: dir,
    proxy: { state: "none" },
    openDatabase,
    now: () => NOW,
    sleep: async (ms) => void sleeps.push(ms),
    primary: async (req) => {
      calls.push(`primary:${req.id}`);
      return primaryAnswers.get(req.id) ?? res("error", { detail: "no answer" });
    },
    fallback: async (req) => {
      calls.push(`fallback:${req.id}`);
      fallbackReqs.push(req);
      return fallbackAnswers.get(req.id) ?? res("error", { detail: "no answer" });
    },
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    ...over,
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "run-transcripts-"));
  out = [];
  err = [];
  sleeps = [];
  calls = [];
  fallbackReqs = [];
  primaryAnswers = new Map();
  fallbackAnswers = new Map();
  withDb(() => undefined);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("chain", () => {
  it("primary ok: fallback is not called and the mechanism is primary", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), okText("primary"));
    expect(await runTranscripts(deps(), [])).toBe(0);
    expect(calls).toEqual([`primary:${V(1)}`]);
    expect(stored(V(1))).toMatchObject({ status: "ok", mechanism: "primary", language: "pl", chars: 12 });
  });

  it("primary no_captions + fallback ok: ok via fallback, which got primary's language", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), res("no_captions", { language: "de" }));
    fallbackAnswers.set(V(1), okText("fallback", "de"));
    await runTranscripts(deps(), []);
    expect(fallbackReqs).toEqual([{ id: V(1), lang: "de" }]);
    const row = stored(V(1))!;
    expect(row).toMatchObject({ status: "ok", mechanism: "fallback" });
    expect(row.detail).toContain("primary: no_captions");
    expect(row.detail).toContain("fallback: ok");
  });

  it("the audio language base wins for the fallback", async () => {
    addItem({ id: V(1), audioLanguage: "en-US" });
    primaryAnswers.set(V(1), res("no_captions", { language: "de" }));
    fallbackAnswers.set(V(1), res("no_captions"));
    await runTranscripts(deps(), []);
    expect(fallbackReqs).toEqual([{ id: V(1), lang: "en" }]);
  });

  it.each([
    ["blocked", "no_captions", "blocked"],
    ["error", "no_captions", "no_captions"],
    ["unavailable", "blocked", "blocked"],
    ["blocked", "unavailable", "blocked"],
    ["blocked", "error", "blocked"],
  ] as const)("merges %s + %s into %s with both mechanisms in the detail", async (p, f, expected) => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), res(p, { detail: "pd" }));
    fallbackAnswers.set(V(1), res(f, { detail: "fd" }));
    await runTranscripts(deps(), []);
    const row = stored(V(1))!;
    expect(row.status).toBe(expected);
    expect(row.mechanism).toBeNull();
    expect(row.detail).toBe(`primary: ${p} pd; fallback: ${f} fd`);
  });

  it("a merged blocked video is waiting again on the next run (TR-1)", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), res("unavailable", { detail: "pd" }));
    fallbackAnswers.set(V(1), res("blocked", { detail: "fd" }));
    await runTranscripts(deps(), []);
    calls.length = 0;
    await runTranscripts(deps(), []);
    expect(calls).toContain(`primary:${V(1)}`);
  });

  it("a long primary detail does not cut the fallback half out of the stored detail (T-8)", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), res("blocked", { detail: "x".repeat(190) }));
    fallbackAnswers.set(V(1), res("blocked", { detail: `fd${"z".repeat(190)}` }));
    await runTranscripts(deps(), []);
    const detail = stored(V(1))!.detail!;
    expect(detail).toContain("fallback: blocked fd");
    expect(detail.length).toBeGreaterThan(200); // each half is capped, the joined string is not
  });
});

describe("batch degraded count", () => {
  it("an ok row whose primary detail starts 'innertube ' is counted as degraded=1", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), { ...okText("primary"), detail: "innertube LOGIN_REQUIRED; path=watch" });
    await runTranscripts(deps(), []);
    expect(out.at(-1)).toBe("transcripts: ok=1 no_captions=0 unavailable=0 age_restricted=0 blocked=0 error=0 degraded=1 exhausted=0 uncounted=0");
  });
});

describe("batch", () => {
  it("handles only waiting videos in order, sleeps 2000 ms between them and prints the lines", async () => {
    addItem({ id: V(1), publishedAt: "2026-11-01T00:00:00Z" });
    addItem({ id: V(2), publishedAt: "2026-11-02T00:00:00Z" });
    addItem({ id: V(3), kind: "post" });
    addItem({ id: V(4), filterStatus: "too_short" });
    primaryAnswers.set(V(1), okText("primary"));
    primaryAnswers.set(V(2), okText("primary", "en"));
    expect(await runTranscripts(deps({ proxy: { state: "set" } }), [])).toBe(0);
    expect(calls).toEqual([`primary:${V(1)}`, `primary:${V(2)}`]);
    expect(sleeps).toEqual([2000]);
    expect(out[0]).toBe("transcripts: 2 videos waiting exhausted=0 proxy=set");
    expect(out[1]).toBe(`video=${V(1)} status=ok mechanism=primary lang=pl chars=12 attempts=1`);
    expect(out[2]).toBe(`video=${V(2)} status=ok mechanism=primary lang=en chars=12 attempts=1`);
    expect(out[3]).toBe("transcripts: ok=2 no_captions=0 unavailable=0 age_restricted=0 blocked=0 error=0 degraded=0 exhausted=0 uncounted=0");
    expect(out.join("\n")).not.toContain("cześć");
  });

  it("a lone blocked video is stored uncounted; no language prints a dash, the detail is quoted, counted=pending", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), res("blocked", { detail: "bot wall" }));
    fallbackAnswers.set(V(1), res("blocked"));
    expect(await runTranscripts(deps(), [])).toBe(1);
    expect(await runTranscripts(deps(), [])).toBe(1);
    expect(stored(V(1))!.attempts).toBe(0);
    expect(out.find((l) => l.startsWith("video=") && l.includes("status=blocked"))).toBe(
      `video=${V(1)} status=blocked mechanism=none lang=- chars=0 attempts=0 detail="primary: blocked bot wall; fallback: blocked" counted=pending`,
    );
  });

  it("stops after 3 blocked videos in a row, leaves the 4th untouched and exits 1", async () => {
    for (let i = 1; i <= 4; i++) {
      addItem({ id: V(i), publishedAt: `2026-11-0${i}T00:00:00Z` });
      primaryAnswers.set(V(i), res("blocked"));
      fallbackAnswers.set(V(i), res("blocked"));
    }
    expect(await runTranscripts(deps(), [])).toBe(1);
    expect(out).toContain("stopped: 3 videos failed in a row (blocked=3 error=0)");
    expect(stored(V(4))).toBeUndefined();
    expect(calls).not.toContain(`primary:${V(4)}`);
  });

  it("an ok video between blocked ones resets the streak", async () => {
    for (let i = 1; i <= 4; i++) addItem({ id: V(i), publishedAt: `2026-11-0${i}T00:00:00Z` });
    for (const i of [1, 2, 4]) {
      primaryAnswers.set(V(i), res("blocked"));
      fallbackAnswers.set(V(i), res("blocked"));
    }
    primaryAnswers.set(V(3), okText("primary"));
    await runTranscripts(deps(), []);
    expect(out.some((l) => l.startsWith("stopped:"))).toBe(false);
    expect(stored(V(4))).toBeDefined();
  });

  // Contract: the daily wrapper (deploy/systemd/ai-digest-run.sh classifier) reads `^stopped: ` and `(record|count)=failed`.
  it("contract: an item-only failure prints neither a stopped: line nor record/count=failed", async () => {
    addItem({ id: V(1), publishedAt: "2026-11-01T00:00:00Z" });
    addItem({ id: V(2), publishedAt: "2026-11-02T00:00:00Z" });
    primaryAnswers.set(V(1), res("blocked"));
    fallbackAnswers.set(V(1), res("blocked"));
    primaryAnswers.set(V(2), okText("primary"));
    expect(await runTranscripts(deps(), [])).toBe(1);
    expect(out.some((l) => /^stopped: /.test(l))).toBe(false);
    expect([...out, ...err].some((l) => /(record|count)=failed/.test(l))).toBe(false);
  });

  it("contract: the streak stop prints exactly one stdout line starting with stopped: ", async () => {
    for (let i = 1; i <= 4; i++) {
      addItem({ id: V(i), publishedAt: `2026-11-0${i}T00:00:00Z` });
      primaryAnswers.set(V(i), res("blocked"));
      fallbackAnswers.set(V(i), res("blocked"));
    }
    await runTranscripts(deps(), []);
    expect(out.filter((l) => /^stopped: /.test(l))).toHaveLength(1);
  });

  it("zero waiting videos: message and exit 0", async () => {
    expect(await runTranscripts(deps(), [])).toBe(0);
    expect(out).toContain("No videos waiting for a transcript");
  });

  it("final non-ok statuses exit 0, error exits 1", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), res("unavailable"));
    fallbackAnswers.set(V(1), res("unavailable"));
    expect(await runTranscripts(deps(), [])).toBe(0);
    addItem({ id: V(2) });
    expect(await runTranscripts(deps(), [])).toBe(1);
  });

  it("a mechanism that throws is recorded as error", async () => {
    addItem({ id: V(1) });
    const d = deps({ primary: async () => { throw new Error("kaboom http://u:pw@h:1/"); } });
    fallbackAnswers.set(V(1), res("error"));
    expect(await runTranscripts(d, [])).toBe(1);
    expect(stored(V(1))!.detail).toContain("kaboom");
    expect(stored(V(1))!.detail).not.toContain("pw");
  });
});

describe("single id", () => {
  it("fetches an accepted video: text to out, status line to err", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), okText("primary"));
    expect(await runTranscripts(deps(), [V(1)])).toBe(0);
    expect(out).toEqual(["[00:01] cześć"]);
    expect(err).toEqual([`video=${V(1)} status=ok mechanism=primary lang=pl chars=12 attempts=1`]);
  });

  it("an ok row is served from the store without calling a mechanism", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), okText("primary"));
    await runTranscripts(deps(), [V(1)]);
    calls.length = 0;
    out.length = 0;
    expect(await runTranscripts(deps(), [V(1)])).toBe(0);
    expect(calls).toEqual([]);
    expect(out).toEqual(["[00:01] cześć"]);
  });

  it("a failing single video exits 1 and prints no text", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), res("blocked"));
    fallbackAnswers.set(V(1), res("blocked"));
    expect(await runTranscripts(deps(), [V(1)])).toBe(1);
    expect(out).toEqual([]);
  });

  it.each([
    ["unknown id", () => V(9)],
    ["pending item", () => { addItem({ id: V(2), filterStatus: "pending" }); return V(2); }],
    ["too_short item", () => { addItem({ id: V(3), filterStatus: "too_short" }); return V(3); }],
    ["post", () => { addItem({ id: V(4), kind: "post" }); return V(4); }],
  ])("%s: message and exit 2", async (_name, setup) => {
    const id = setup();
    expect(await runTranscripts(deps(), [id])).toBe(2);
    expect(err.join("\n")).toContain(id);
    expect(calls).toEqual([]);
  });

  it("two arguments or a malformed id: usage and exit 2", async () => {
    expect(await runTranscripts(deps(), ["a", "b"])).toBe(2);
    expect(await runTranscripts(deps(), ["short"])).toBe(2);
    expect(err.every((l) => l.startsWith("usage:"))).toBe(true);
    expect(err).toHaveLength(2);
  });

  it("a database that cannot open: scrubbed message and exit 2", async () => {
    const d = deps({ openDatabase: () => { throw new Error("cannot open http://u:s3cret@h/x"); } });
    expect(await runTranscripts(d, [])).toBe(2);
    expect(err.join("\n")).toContain("http://***@h/x");
    expect(err.join("\n")).not.toContain("s3cret");
  });
});

describe("real entry point under tsx", () => {
  it("transcripts a b: exit 2 with the usage line and no database", () => {
    const empty = mkdtempSync(join(tmpdir(), "run-transcripts-entry-"));
    const env: NodeJS.ProcessEnv = { ...process.env, AI_DIGEST_ROOT: empty };
    for (const k of ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "NODE_USE_ENV_PROXY"]) delete env[k];
    const r = spawnSync(join(REPO, "node_modules/.bin/tsx"), [join(REPO, "src/core/cli.ts"), "transcripts", "a", "b"], {
      cwd: empty, env, encoding: "utf8",
    });
    const created = existsSync(join(empty, "data", "ai-digest.db"));
    rmSync(empty, { recursive: true, force: true });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("usage: transcripts");
    expect(created).toBe(false);
  }, 60_000);
});

describe("per-video failures", () => {
  it("an exception inside one video is one status=error line and the summary still prints", async () => {
    addItem({ id: V(1), publishedAt: "2026-11-01T00:00:00Z" });
    addItem({ id: V(2), publishedAt: "2026-11-02T00:00:00Z" });
    primaryAnswers.set(V(1), okText("primary"));
    primaryAnswers.set(V(2), okText("primary"));
    let n = 0;
    const code = await runTranscripts(
      deps({
        now: () => {
          if (++n === 3) throw Object.assign(new Error("database is locked"), { code: "SQLITE_BUSY" });
          return NOW;
        },
      }),
      [],
    );
    expect(code).toBe(1);
    const errLine = out.find((l) => l.includes("status=error"));
    expect(errLine).toMatch(/^video=vid\d+ status=error/);
    expect(errLine).toContain("SQLITE_BUSY");
    expect(out.at(-1)).toContain("error=1");
  });

  it("a mechanism throwing with a cause code stores that code", async () => {
    addItem({ id: V(1) });
    const code = await runTranscripts(
      deps({
        primary: async () => {
          throw new TypeError("fetch failed", { cause: { code: "EPIPE" } });
        },
        fallback: async () => res("error", { detail: "x" }),
      }),
      [],
    );
    expect(code).toBe(1);
    expect(stored(V(1))!.detail).toContain("EPIPE");
  });
});

const failNTimes = (id: string, status: "blocked" | "error", n: number) =>
  withDb((db) => {
    const st = createTranscriptStore(db);
    for (let i = 0; i < n; i++) st.recordAttempt(id, { status }, "2026-11-10T00:00:00Z");
  });

describe("attempt limit and failure policy", () => {
  it("3 mixed blocked/error results in a row stop the batch; the 4th stays untouched; exit 1", async () => {
    for (let i = 1; i <= 4; i++) addItem({ id: V(i), publishedAt: `2026-11-0${i}T00:00:00Z` });
    primaryAnswers.set(V(1), res("blocked"));
    fallbackAnswers.set(V(1), res("blocked"));
    primaryAnswers.set(V(2), res("error"));
    fallbackAnswers.set(V(2), res("error"));
    primaryAnswers.set(V(3), res("blocked"));
    fallbackAnswers.set(V(3), res("blocked"));
    expect(await runTranscripts(deps(), [])).toBe(1);
    expect(out).toContain("stopped: 3 videos failed in a row (blocked=2 error=1)");
    expect(stored(V(4))).toBeUndefined();
  });

  it("an ok between failures resets the mixed streak", async () => {
    for (let i = 1; i <= 4; i++) addItem({ id: V(i), publishedAt: `2026-11-0${i}T00:00:00Z` });
    primaryAnswers.set(V(1), res("blocked"));
    fallbackAnswers.set(V(1), res("blocked"));
    primaryAnswers.set(V(2), res("error"));
    fallbackAnswers.set(V(2), res("error"));
    primaryAnswers.set(V(3), okText("primary"));
    await runTranscripts(deps(), []);
    expect(out.some((l) => l.startsWith("stopped:"))).toBe(false);
    expect(stored(V(4))).toBeDefined();
  });

  it("a video whose attempt reaches the limit prints an exhausted line; header and summary count exhausted", async () => {
    addItem({ id: V(1) });
    addItem({ id: V(2) });
    failNTimes(V(1), "blocked", 2);
    primaryAnswers.set(V(1), res("blocked"));
    fallbackAnswers.set(V(1), res("blocked"));
    primaryAnswers.set(V(2), okText("primary"));
    await runTranscripts(deps(), []);
    expect(out).toContain(`video=${V(1)} exhausted attempts=3 status=blocked`);
    expect(out[0]).toBe("transcripts: 2 videos waiting exhausted=0 proxy=none");
    expect(out.at(-1)).toMatch(/ exhausted=1 uncounted=0$/);
  });

  it("an exhausted video is not attempted by the batch, and the header counts it", async () => {
    addItem({ id: V(1) });
    addItem({ id: V(2) });
    failNTimes(V(1), "error", 3);
    primaryAnswers.set(V(2), okText("primary"));
    expect(await runTranscripts(deps(), [])).toBe(0);
    expect(calls).toEqual([`primary:${V(2)}`]);
    expect(out[0]).toBe("transcripts: 1 videos waiting exhausted=1 proxy=none");
    // The summary line counts videos exhausted by this batch only, like `summarise`.
    expect(out.at(-1)).toMatch(/ exhausted=0 uncounted=0$/);
  });

  it("the single-id command still attempts an exhausted video; its failure is never counted", async () => {
    addItem({ id: V(1) });
    failNTimes(V(1), "blocked", 3);
    primaryAnswers.set(V(1), res("blocked"));
    fallbackAnswers.set(V(1), res("blocked"));
    expect(await runTranscripts(deps(), [V(1)])).toBe(1);
    expect(calls).toContain(`primary:${V(1)}`);
    expect(stored(V(1))!.attempts).toBe(3);
  });

  it("a throw before the attempt is stored writes an error row with the scrubbed detail, uncounted", async () => {
    addItem({ id: V(1) });
    let n = 0;
    await runTranscripts(
      deps({
        now: () => {
          if (++n === 2) throw new Error("database is locked http://u:pw@h:1/");
          return NOW;
        },
      }),
      [],
    );
    const row = stored(V(1))!;
    expect(row).toMatchObject({ status: "error", attempts: 0 });
    expect(row.detail).toContain("database is locked");
    expect(row.detail).not.toContain("pw");
  });

  it("when the row write in the catch throws too, the line says record=failed and the batch goes on", async () => {
    addItem({ id: V(1), publishedAt: "2026-11-01T00:00:00Z" });
    addItem({ id: V(2), publishedAt: "2026-11-02T00:00:00Z" });
    primaryAnswers.set(V(2), okText("primary"));
    let n = 0;
    const code = await runTranscripts(
      deps({
        now: () => {
          n += 1;
          if (n === 2 || n === 3) throw new Error("database is locked");
          return NOW;
        },
      }),
      [],
    );
    expect(code).toBe(1);
    expect(out.find((l) => l.startsWith(`video=${V(1)} status=error`))).toContain("record=failed");
    expect(stored(V(1))).toBeUndefined();
    expect(stored(V(2))).toMatchObject({ status: "ok" });
  });

  it("record=failed over an older failing row: a later pass does not count the unstored failure", async () => {
    addItem({ id: V(1), publishedAt: "2026-11-01T00:00:00Z" });
    addItem({ id: V(2), publishedAt: "2026-11-02T00:00:00Z" });
    failNTimes(V(1), "error", 2);
    failNTimes(V(2), "error", 2);
    primaryAnswers.set(V(2), okText("primary"));
    let n = 0;
    await runTranscripts(
      deps({
        now: () => {
          n += 1;
          if (n === 2 || n === 3) throw new Error("database is locked");
          return NOW;
        },
      }),
      [],
    );
    expect(out.find((l) => l.startsWith(`video=${V(1)} status=error`))).toContain("record=failed");
    expect(stored(V(2))).toMatchObject({ status: "ok" });
    expect(stored(V(1))).toMatchObject({ status: "error", attempts: 2 });
    expect(out).not.toContain(`video=${V(1)} counted attempts=3`);
  });

  it("a throw after the attempt was stored records nothing more: blocked stays blocked, uncounted", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), res("blocked"));
    fallbackAnswers.set(V(1), res("blocked"));
    let thrown = false;
    await runTranscripts(
      deps({
        out: (l) => {
          if (!thrown && l.startsWith(`video=${V(1)} status=blocked`)) {
            thrown = true;
            throw new Error("stdout closed");
          }
          out.push(l);
        },
      }),
      [],
    );
    expect(thrown).toBe(true);
    expect(stored(V(1))).toMatchObject({ status: "blocked", attempts: 0 });
  });
});

describe("environment failures do not spend attempts (rule R)", () => {
  const failV = (i: number, status: "blocked" | "error" = "blocked") => {
    primaryAnswers.set(V(i), res(status));
    fallbackAnswers.set(V(i), res(status));
  };
  const addN = (n: number) => {
    for (let i = 1; i <= n; i++) addItem({ id: V(i), publishedAt: `2026-11-0${i}T00:00:00Z` });
  };

  it("an outage (3 failures in a row, stopped) leaves every row at its previous attempts", async () => {
    addN(3);
    failNTimes(V(1), "blocked", 1);
    failNTimes(V(2), "error", 2);
    for (const i of [1, 2, 3]) failV(i);
    expect(await runTranscripts(deps(), [])).toBe(1);
    expect(out.some((l) => l.startsWith("stopped:"))).toBe(true);
    expect(stored(V(1))!.attempts).toBe(1);
    expect(stored(V(2))!.attempts).toBe(2);
    expect(stored(V(3))!.attempts).toBe(0);
    expect(out.at(-1)).toMatch(/ uncounted=3$/);
  });

  it("two failures followed by an ok are counted after the ok", async () => {
    addN(3);
    failV(1);
    failV(2, "error");
    primaryAnswers.set(V(3), okText("primary"));
    await runTranscripts(deps(), []);
    expect(stored(V(1))!.attempts).toBe(1);
    expect(stored(V(2))!.attempts).toBe(1);
    expect(out).toContain(`video=${V(1)} counted attempts=1`);
    expect(out).toContain(`video=${V(2)} counted attempts=1`);
    expect(out.at(-1)).toMatch(/ uncounted=0$/);
  });

  it("an ok then a failure at the natural end: the failure is counted", async () => {
    addN(2);
    primaryAnswers.set(V(1), okText("primary"));
    failV(2);
    await runTranscripts(deps(), []);
    expect(stored(V(2))!.attempts).toBe(1);
    expect(out.at(-1)).toMatch(/ uncounted=0$/);
  });

  it("a lone failure with no pass is not counted", async () => {
    addN(1);
    failV(1);
    await runTranscripts(deps(), []);
    expect(stored(V(1))).toMatchObject({ status: "blocked", attempts: 0 });
    expect(out.at(-1)).toMatch(/ uncounted=1$/);
  });

  it("a pending failure reaching the limit prints an exhausted line when counted", async () => {
    addN(2);
    failNTimes(V(1), "blocked", 2);
    failV(1);
    primaryAnswers.set(V(2), okText("primary"));
    await runTranscripts(deps(), []);
    expect(stored(V(1))!.attempts).toBe(3);
    expect(out).toContain(`video=${V(1)} exhausted attempts=3 status=blocked`);
    expect(out.at(-1)).toMatch(/ exhausted=1 uncounted=0$/);
  });

  it("a throw caught by the batch is counted after an ok and prints exhausted (#6)", async () => {
    addN(2);
    failNTimes(V(1), "error", 2);
    failNTimes(V(2), "error", 2); // same attempts as V(1), so the batch order is by publication
    primaryAnswers.set(V(2), okText("primary"));
    let n = 0;
    await runTranscripts(
      deps({
        now: () => {
          if (++n === 2) throw new Error("database is locked");
          return NOW;
        },
      }),
      [],
    );
    expect(stored(V(1))).toMatchObject({ status: "error", attempts: 3 });
    expect(out).toContain(`video=${V(1)} exhausted attempts=3 status=error`);
  });
});

describe("stuck-video age bound (#9)", () => {
  const DAY = 24 * 3600_000;
  const seen = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
  const failV = (i: number, status: "blocked" | "error" = "blocked") => {
    primaryAnswers.set(V(i), res(status));
    fallbackAnswers.set(V(i), res(status));
  };
  const outage = (firstAge: number) => {
    addItem({ id: V(1), publishedAt: "2026-11-01T00:00:00Z", seenAt: seen(firstAge) });
    addItem({ id: V(2), publishedAt: "2026-11-02T00:00:00Z", seenAt: seen(DAY) });
    addItem({ id: V(3), publishedAt: "2026-11-03T00:00:00Z", seenAt: seen(DAY) });
    for (const i of [1, 2, 3]) failV(i);
  };

  it("an outage batch counts the failure of a video waiting more than 7 days at once", async () => {
    outage(7 * DAY + 1000);
    expect(await runTranscripts(deps(), [])).toBe(1);
    expect(out.some((l) => l.startsWith("stopped:"))).toBe(true);
    expect(stored(V(1))!.attempts).toBe(1);
    expect(stored(V(2))!.attempts).toBe(0);
    expect(stored(V(3))!.attempts).toBe(0);
    expect(out.find((l) => l.startsWith(`video=${V(1)} status=blocked`))).toMatch(/ counted=age$/);
    expect(out.find((l) => l.startsWith(`video=${V(2)} status=blocked`))).toMatch(/ counted=pending$/);
    expect(out.at(-1)).toMatch(/ uncounted=2$/);
  });

  it("exactly 7 days counts; 7 days minus one second stays pending", async () => {
    outage(7 * DAY);
    await runTranscripts(deps(), []);
    expect(stored(V(1))!.attempts).toBe(1);
    rmSync(dir, { recursive: true, force: true });
    dir = mkdtempSync(join(tmpdir(), "run-transcripts-"));
    withDb(() => undefined);
    outage(7 * DAY - 1000);
    await runTranscripts(deps(), []);
    expect(stored(V(1))!.attempts).toBe(0);
  });

  it("an aged video reaching the limit prints an exhausted line and counts in the summary", async () => {
    addItem({ id: V(1), seenAt: seen(8 * DAY) });
    failNTimes(V(1), "blocked", 2);
    failV(1);
    await runTranscripts(deps(), []);
    expect(stored(V(1))!.attempts).toBe(3);
    expect(out).toContain(`video=${V(1)} exhausted attempts=3 status=blocked`);
    expect(out.at(-1)).toMatch(/ exhausted=1 uncounted=0$/);
  });

  it("a throw caught by the per-video catch on an aged video is counted", async () => {
    addItem({ id: V(1), seenAt: seen(8 * DAY) });
    let n = 0;
    await runTranscripts(
      deps({
        now: () => {
          if (++n === 2) throw new Error("database is locked");
          return NOW;
        },
      }),
      [],
    );
    expect(stored(V(1))).toMatchObject({ status: "error", attempts: 1 });
  });

  it("when the row write failed too, nothing is counted", async () => {
    addItem({ id: V(1), seenAt: seen(8 * DAY) });
    let n = 0;
    await runTranscripts(
      deps({
        now: () => {
          n += 1;
          if (n === 2 || n === 3) throw new Error("database is locked");
          return NOW;
        },
      }),
      [],
    );
    expect(stored(V(1))).toBeUndefined();
    expect(out.find((l) => l.startsWith(`video=${V(1)} status=error`))).toContain("record=failed");
  });
});

describe("database errors end one video, never the batch", () => {
  const DAY = 24 * 3600_000;
  const lockedOpen =
    (fail: (sql: string, call: number) => Error | undefined): RunTranscriptsDeps["openDatabase"] =>
    (path) =>
      faultyDb(openDatabase(path), fail);
  const busy = () => Object.assign(new Error("database is locked"), { code: "SQLITE_BUSY" });
  const countFails = (sql: string) =>
    sql.startsWith("UPDATE transcripts SET attempts") ? Object.assign(new Error("disk I/O error"), { code: "SQLITE_IOERR" }) : undefined;
  // A rejection would hide the exit code, so it is turned into a value the assertion can show.
  const run = (d: RunTranscriptsDeps) => runTranscripts(d, []).catch((e: unknown) => `threw: ${String(e)}`);
  const blocked = (i: number) => {
    primaryAnswers.set(V(i), res("blocked"));
    fallbackAnswers.set(V(i), res("blocked"));
  };

  it("an unrecorded failure is not a pass: an earlier pending failure stays uncounted (EF-1)", async () => {
    addItem({ id: V(1), publishedAt: "2026-11-01T00:00:00Z" });
    addItem({ id: V(2), publishedAt: "2026-11-02T00:00:00Z" });
    blocked(1);
    primaryAnswers.set(V(2), res("error", { detail: "x" }));
    fallbackAnswers.set(V(2), res("error", { detail: "x" }));
    // V(1)'s attempt write is insert call 1; every later insert (V(2)'s attempt and its catch-side write) fails.
    const fail = (sql: string, n: number) => (sql.startsWith("INSERT INTO transcripts") && n >= 2 ? busy() : undefined);
    expect(await run(deps({ openDatabase: lockedOpen(fail) }))).toBe(1);
    expect(stored(V(1))).toMatchObject({ status: "blocked", attempts: 0 });
    expect(out.at(-1)).toMatch(/ uncounted=1$/);
    expect(out.some((l) => l.includes("counted attempts="))).toBe(false);
  });

  it("the record=failed line names the cause (RT-3)", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), okText("primary"));
    const d = deps({ openDatabase: lockedOpen((sql) => (sql.startsWith("INSERT INTO transcripts") ? busy() : undefined)) });
    expect(await run(d)).toBe(1);
    const l = out.find((x) => x.startsWith(`video=${V(1)} status=error`))!;
    expect(l).toContain(" record=failed | ");
    expect(l).toContain("SQLITE_BUSY");
  });

  it("a write failing after attempt() stored an ok row does not raise uncounted (env #8)", async () => {
    addItem({ id: V(1) });
    primaryAnswers.set(V(1), okText("primary"));
    let thrown = false;
    const code = await run(
      deps({
        out: (l) => {
          if (!thrown && l.startsWith(`video=${V(1)} status=ok`)) {
            thrown = true;
            throw new Error("stdout closed");
          }
          out.push(l);
        },
      }),
    );
    expect(thrown).toBe(true);
    expect(code).toBe(1);
    expect(stored(V(1))).toMatchObject({ status: "ok" });
    expect(out.at(-1)).toMatch(/ uncounted=0$/);
  });

  it("a countAttempt that throws in settle prints count=failed and the batch reaches its summary (EF-5)", async () => {
    addItem({ id: V(1), publishedAt: "2026-11-01T00:00:00Z" });
    addItem({ id: V(2), publishedAt: "2026-11-02T00:00:00Z" });
    blocked(1);
    primaryAnswers.set(V(2), okText("primary"));
    const code = await run(deps({ openDatabase: lockedOpen(countFails) }));
    expect(code).toBe(1);
    const l = out.find((x) => x.startsWith(`video=${V(1)} count=failed`))!;
    expect(l).toContain("SQLITE_IOERR");
    expect(stored(V(2))).toMatchObject({ status: "ok" });
    expect(out.at(-1)).toMatch(/^transcripts: .* uncounted=0$/);
  });

  it("the same on an aged video, settled at once, and the next video is still fetched", async () => {
    const seen = new Date(NOW.getTime() - 8 * DAY).toISOString();
    addItem({ id: V(1), publishedAt: "2026-11-01T00:00:00Z", seenAt: seen });
    addItem({ id: V(2), publishedAt: "2026-11-02T00:00:00Z" });
    blocked(1);
    primaryAnswers.set(V(2), okText("primary"));
    const code = await run(deps({ openDatabase: lockedOpen(countFails) }));
    expect(code).toBe(1);
    expect(out.some((x) => x.startsWith(`video=${V(1)} count=failed`))).toBe(true);
    expect(stored(V(2))).toMatchObject({ status: "ok" });
    expect(out.at(-1)).toMatch(/^transcripts: /);
  });
});
