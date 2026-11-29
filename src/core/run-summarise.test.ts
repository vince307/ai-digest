import { spawnSync } from "node:child_process";
import { SUMMARISE_EXHAUSTED_ERE, SUMMARISE_SETTINGS_ERE_PREVIOUS, SUMMARISE_SETTINGS_WORD_ERE, SUMMARISE_VERDICT_WINDOW_ERE } from "../../deploy/engine-line-fixtures";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createItemStore, type NewItem } from "./db/items";
import { openDatabase } from "./db/open";
import { createPostTextStore } from "./db/post-texts";
import { createSummaryStore } from "./db/summaries";
import { createTranscriptStore } from "./db/transcripts";
import { defaultRunSummariseDeps, runSummarise, type RunSummariseDeps } from "./run-summarise";
import { closeSettingsDbs } from "./db/settings";
import { savePromptVersion, setModel } from "./settings/operations";
import type { Summariser, SummariseOutcome } from "./summarise/agent";
import { faultyDb } from "./test-fault-db";
import type { Summary } from "./summarise/schema";

const REPO = resolve(__dirname, "../..");
const NOW = new Date("2026-11-10T12:00:00Z");
const V = (n: number) => `vid${String(n).padStart(8, "0")}`;
const SHA = "0123456789abcdef".repeat(4);
const POST_SHA = "fedcba98".repeat(8);
const SUMMARY: Summary = {
  tldr: "Krótko.",
  whats_new: ["Nowość"],
  for_whom: "Dla devów",
  verdict: "watch",
  verdict_reason: "Warto",
  highlights: [],
  tags: [],
};
const HDR = " model=claude-sonnet-5-5 prompt=image/01234567 post_prompt=image/fedcba98 settings=absent";
const OK: SummariseOutcome = { ok: true, summary: SUMMARY, model: "claude-x-1", usage: { in: 1 }, costUsd: 0.5, attempts: 1 };
const FAIL: SummariseOutcome = { ok: false, reason: "bad output", auth: false, limit: false, environment: false, attempts: 2 };
const ENV: SummariseOutcome = { ok: false, reason: "api error status=529: Overloaded", auth: false, limit: false, environment: true, attempts: 2 };
const AUTH: SummariseOutcome = { ok: false, reason: "api key source", auth: true, limit: false, environment: false, attempts: 1 };
const LIMIT: SummariseOutcome = { ok: false, reason: "rate limit 429", auth: false, limit: true, environment: false, attempts: 1 };

let dir: string;
let out: string[];
let err: string[];
let messages: string[];
let postMessages: string[];
let calls: string[];
let answers: SummariseOutcome[];

// The verdict and window words of the summary line have their own rows below; older rows compare the rest of the line.
const legacy = (lines: string[]) =>
  lines.map((l) => l.replace(/ watch=\S+ skim=\S+ skip=\S+ post_watch=\S+ post_skim=\S+ post_skip=\S+ recent_watch=\S+ recent_skim=\S+ recent_skip=\S+/, ""));
const NOTHING_LINE = "summarise: ok=0 failed=0 exhausted=0 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0";
const dbPath = () => join(dir, "data", "ai-digest.db");
const withDb = <T>(fn: (db: ReturnType<typeof openDatabase>) => T): T => {
  const db = openDatabase(dbPath());
  try {
    return fn(db);
  } finally {
    db.close();
  }
};
const addVideo = (n: number, over: Partial<NewItem> = {}, transcript: "ok" | "error" | "none" = "ok") =>
  withDb((db) => {
    createItemStore(db).insertItem({
      id: V(n),
      sourceId: "UC1",
      title: `T ${n}`,
      url: `https://www.youtube.com/watch?v=${V(n)}`,
      publishedAt: `2026-11-0${n}T00:00:00Z`,
      seenAt: "2026-11-07T06:00:00Z",
      kind: "video",
      durationSec: 600,
      audioLanguage: null,
      filterStatus: "accepted",
      ...over,
    });
    if (transcript !== "none") {
      createTranscriptStore(db).recordAttempt(
        V(n),
        transcript === "ok" ? { status: "ok", mechanism: "primary", language: "pl", trackKind: "manual", text: `tekst ${n}`, chars: 7 } : { status: "error" },
        "2026-11-10T00:00:00Z",
      );
    }
  });
const FEED = "https://www.blog.example.com/feed.xml";
const P = (n: number) => `post-${n.toString(16).padStart(16, "0")}`;
const addPost = (n: number, over: Partial<NewItem> = {}, text: string | null = `tekst wpisu ${n}`, complete = true) =>
  withDb((db) => {
    createItemStore(db).insertItem({
      id: P(n),
      sourceId: FEED,
      title: `Post ${n}`,
      url: `https://blog.example.com/p/${n}`,
      publishedAt: `2026-11-${String(n).padStart(2, "0")}T00:00:00Z`,
      seenAt: "2026-11-07T06:00:00Z",
      kind: "post",
      durationSec: null,
      audioLanguage: null,
      filterStatus: "accepted",
      ...over,
    });
    if (text !== null) {
      createPostTextStore(db).insert({ itemId: P(n), origin: "feed", complete, text, fetchedAt: "2026-11-10T00:00:00Z", detail: null });
    }
  });
const postFailure = (n: number) => withDb((db) => createSummaryStore(db).failure(P(n)));
const postStored = (n: number) => withDb((db) => createSummaryStore(db).get(P(n)));
const seedPostFailures = (n: number, times: number) =>
  withDb((db) => {
    for (let i = 0; i < times; i++) createSummaryStore(db).recordFailure(P(n), "seed", "2026-11-09T00:00:00Z");
  });
const failure = (n: number) => withDb((db) => createSummaryStore(db).failure(V(n)));
const seedFailures = (n: number, times: number, reason = "seed") =>
  withDb((db) => {
    for (let i = 0; i < times; i++) createSummaryStore(db).recordFailure(V(n), reason, "2026-11-09T00:00:00Z");
  });
const stored = (n: number) => withDb((db) => createSummaryStore(db).get(V(n)));

function deps(over: Partial<RunSummariseDeps> = {}): RunSummariseDeps {
  const summarise: Summariser = async (message) => {
    messages.push(message);
    calls.push("video");
    return answers.shift() ?? OK;
  };
  const summarisePost: Summariser = async (message) => {
    postMessages.push(message);
    calls.push("post");
    return answers.shift() ?? OK;
  };
  return {
    root: dir,
    env: {} as NodeJS.ProcessEnv,
    openDatabase,
    now: () => NOW,
    prompt: { text: "SYS", sha256: SHA },
    channels: () => new Map([["UC1", "@kanal"]]),
    summarise,
    postPrompt: { text: "POSTSYS", sha256: POST_SHA },
    summarisePost,
    settings: { model: "claude-sonnet-5-5", promptSource: "image", postPromptSource: "image", store: "absent" },
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    ...over,
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "run-summarise-"));
  out = [];
  err = [];
  messages = [];
  postMessages = [];
  calls = [];
  answers = [];
  withDb(() => undefined);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("single id", () => {
  it("summarises, saves the row, prints JSON on out and the status line on err", async () => {
    addVideo(1);
    expect(await runSummarise(deps(), [V(1)])).toBe(0);
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain("Kanał: @kanal");
    expect(stored(1)).toMatchObject({
      summary: SUMMARY,
      model: "claude-x-1",
      promptSha256: SHA,
      inputChars: 7,
      trimmed: false,
      usage: { in: 1 },
      costUsd: 0.5,
      createdAt: NOW.toISOString(),
    });
    expect(JSON.parse(out.join("\n"))).toEqual(SUMMARY);
    expect(err).toContain(`video=${V(1)} verdict=watch model=claude-x-1 prompt=01234567 chars=7 trimmed=0 cost_usd=0.5`);
  });

  it("prints the stored JSON for an existing summary without calling the summariser", async () => {
    addVideo(1);
    await runSummarise(deps(), [V(1)]);
    out.length = 0;
    messages.length = 0;
    expect(await runSummarise(deps(), [V(1)])).toBe(0);
    expect(messages).toHaveLength(0);
    expect(JSON.parse(out.join("\n"))).toEqual(SUMMARY);
  });

  it("--force re-summarises, replaces the row and logs the verdict shift", async () => {
    addVideo(1);
    await runSummarise(deps(), [V(1)]);
    answers = [{ ...OK, summary: { ...SUMMARY, verdict: "skip" }, model: "claude-y" }];
    err.length = 0;
    expect(await runSummarise(deps(), ["--force", V(1)])).toBe(0);
    expect(stored(1)).toMatchObject({ model: "claude-y", summary: { verdict: "skip" } });
    expect(err.some((l) => l.includes("verdict watch → skip prompt=01234567"))).toBe(true);
  });

  it("a failure writes no row and exits 1", async () => {
    addVideo(1);
    answers = [FAIL];
    expect(await runSummarise(deps(), [V(1)])).toBe(1);
    expect(stored(1)).toBeUndefined();
    expect(err.join("\n")).toContain("bad output");
  });

  it("an unknown id, a non-accepted item and a missing transcript exit 2 naming the reason", async () => {
    addVideo(1, {}, "error");
    addVideo(2, { filterStatus: "too_short" });
    expect(await runSummarise(deps(), [V(9)])).toBe(2);
    expect(await runSummarise(deps(), [V(2)])).toBe(2);
    err.length = 0;
    expect(await runSummarise(deps(), [V(1)])).toBe(2);
    expect(err.join("\n")).toContain("error");
    expect(messages).toHaveLength(0);
  });

  it("usage errors exit 2: malformed id, two ids, unknown flag", async () => {
    for (const args of [["short"], [V(1), V(2)], ["--bogus", V(1)], ["--force"]]) {
      err.length = 0;
      expect(await runSummarise(deps(), args)).toBe(2);
      expect(err.join("\n")).toContain("usage: summarise");
    }
  });
});

describe("settings header fault tail", () => {
  it("a too_new or unreadable store ends the header with the store's own name and code, and still matches the wrapper's ERE", async () => {
    for (const [store, fault, tail] of [
      ["too_new", Object.assign(new Error("settings.db is at /srv/x"), { code: "DB_TOO_NEW" }), "Error DB_TOO_NEW"],
      ["unreadable", Object.assign(new Error("boom /srv/x"), { name: "SqliteError", code: "SQLITE_NOTADB" }), "SqliteError SQLITE_NOTADB"],
    ] as const) {
      out.length = 0;
      addVideo(1);
      const settings = { model: "claude-sonnet-5-5", promptSource: "image", postPromptSource: "image", store, fault } as const;
      await runSummarise(deps({ settings }), []);
      expect(out[0]).toMatch(new RegExp(` settings=${store} \\| ${tail}$`));
      expect(out[0]).toMatch(new RegExp(SUMMARISE_SETTINGS_WORD_ERE));
      expect(out[0]).toMatch(new RegExp(SUMMARISE_SETTINGS_ERE_PREVIOUS));
      expect(out[0]).not.toContain("/srv/x");
    }
  });

  it("BUSY re-reads put ` settings_retry=<n>` right before ` settings=`; none at 0; both wrapper EREs still match", async () => {
    addVideo(1);
    const base = { model: "claude-sonnet-5-5", promptSource: "image", postPromptSource: "image", store: "unreadable", fault: Object.assign(new Error("b"), { name: "SqliteError", code: "SQLITE_BUSY" }) } as const;
    await runSummarise(deps({ settings: { ...base, retries: 2 } }), []);
    expect(out[0]).toMatch(/ post_prompt=\S+ settings_retry=2 settings=unreadable \| SqliteError SQLITE_BUSY$/);
    expect(out[0]).toMatch(new RegExp(SUMMARISE_SETTINGS_ERE_PREVIOUS));
    expect(out[0]).toMatch(new RegExp(SUMMARISE_SETTINGS_WORD_ERE));
    out.length = 0;
    await runSummarise(deps({ settings: { ...base, retries: 0 } }), []);
    expect(out[0]).not.toContain("settings_retry");
  });

  it("a store without a fault has no tail", async () => {
    addVideo(1);
    const settings = { model: "claude-sonnet-5-5", promptSource: "image", postPromptSource: "image", store: "absent" } as const;
    await runSummarise(deps({ settings }), []);
    expect(out[0]).toMatch(/ settings=absent$/);
  });
});

describe("settings header", () => {
  it("names the stored model, the prompt sources and the store state", async () => {
    addVideo(1);
    const settings = { model: "claude-opus-5-5", promptSource: "data", postPromptSource: "image", store: "ok" } as const;
    expect(await runSummarise(deps({ settings }), [])).toBe(0);
    expect(out[0]).toBe(
      "summarise: 1 videos waiting no_transcript=0 exhausted=0 posts_waiting=0 posts_exhausted=0 model=claude-opus-5-5 prompt=data/01234567 post_prompt=image/fedcba98 settings=ok",
    );
  });

  it("a fallback store state is only a word in the header: exit and the other lines are unchanged", async () => {
    addVideo(1);
    const settings = { model: "claude-sonnet-5-5", promptSource: "image", postPromptSource: "image", store: "too_new" } as const;
    expect(await runSummarise(deps({ settings }), [])).toBe(0);
    expect(out[0]).toMatch(/ settings=too_new$/);
    expect(legacy(out)).toContain("summarise: ok=1 failed=0 exhausted=0 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });
});

describe("defaultRunSummariseDeps reads settings.db of its own root", () => {
  afterEach(() => closeSettingsDbs());

  it("without a store: image prompts, image model, absent, and no file is created", () => {
    rmSync(join(dir, "data"), { recursive: true, force: true });
    const d = defaultRunSummariseDeps(dir);
    expect(d.settings).toEqual({ model: "claude-sonnet-5-5", promptSource: "image", postPromptSource: "image", store: "absent", retries: 0 });
    expect(existsSync(join(dir, "data", "settings.db"))).toBe(false);
  });

  it("with a stored prompt and model: the data prompt and the stored model, even when the process env names another root", () => {
    const env = { AI_DIGEST_ROOT: dir };
    savePromptVersion(env, "summarise", "Prompt z ustawień", NOW);
    setModel(env, "claude-opus-5-5", NOW);
    closeSettingsDbs();
    const saved = process.env.AI_DIGEST_ROOT;
    process.env.AI_DIGEST_ROOT = join(dir, "elsewhere");
    try {
      const d = defaultRunSummariseDeps(dir);
      expect(d.prompt.text).toBe("Prompt z ustawień");
      expect(d.settings).toMatchObject({ model: "claude-opus-5-5", promptSource: "data", postPromptSource: "image", store: "ok" });
    } finally {
      if (saved === undefined) delete process.env.AI_DIGEST_ROOT;
      else process.env.AI_DIGEST_ROOT = saved;
    }
  });

  it("an unreadable store does not stop the batch: image defaults, header word, exit 0", async () => {
    mkdirSync(join(dir, "data"), { recursive: true });
    writeFileSync(join(dir, "data", "settings.db"), "not a sqlite file, only padding text here.......");
    const d = defaultRunSummariseDeps(dir);
    expect(d.settings.store).toBe("unreadable");
    expect(await runSummarise({ ...d, root: dir, out: (l) => out.push(l), err: (l) => err.push(l) }, [])).toBe(0);
    expect(out[0]).toMatch(/ model=claude-sonnet-5-5 prompt=image\/[0-9a-f]{8} post_prompt=image\/[0-9a-f]{8} settings=unreadable \| SqliteError SQLITE_NOTADB$/);
  });
});

describe("batch", () => {
  it("summarises only waiting videos in order and prints a summary line, never the JSON", async () => {
    addVideo(1);
    addVideo(2);
    addVideo(3, {}, "none");
    await runSummarise(deps(), [V(2)]);
    out.length = 0;
    messages.length = 0;
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(out[0]).toBe("summarise: 1 videos waiting no_transcript=1 exhausted=0 posts_waiting=0 posts_exhausted=0" + HDR);
    expect(messages).toHaveLength(1);
    expect(legacy(out)).toContain("summarise: ok=1 failed=0 exhausted=0 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
    expect(out.join("\n")).not.toContain("tldr");
  });

  it("one failure is logged and the next item still runs; exit 1", async () => {
    addVideo(1);
    addVideo(2);
    answers = [FAIL, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(stored(1)).toBeUndefined();
    expect(stored(2)).toBeDefined();
    expect(legacy(out)).toContain("summarise: ok=1 failed=1 exhausted=0 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });

  it("stops after 3 failures in a row and leaves the 4th untouched", async () => {
    for (const n of [1, 2, 3, 4]) addVideo(n);
    answers = [FAIL, FAIL, FAIL, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(messages).toHaveLength(3);
    expect(out).toContain("stopped: 3 summaries failed in a row not_tried=1");
    expect(stored(4)).toBeUndefined();
  });

  // Contract: the daily wrapper (deploy/systemd/ai-digest-run.sh classifier) reads `^stopped: ` and `(record|count)=failed`.
  it.each([
    ["three failures in a row", [FAIL, FAIL, FAIL], 4],
    ["an authentication failure", [AUTH], 3],
    ["a usage or rate limit", [LIMIT], 3],
  ])("contract: %s prints one stdout line starting with stopped: ", async (_name, outcomes, videos) => {
    for (let k = 1; k <= videos; k++) addVideo(k);
    answers = [...outcomes];
    await runSummarise(deps(), []);
    expect(out.filter((l) => /^stopped: /.test(l))).toHaveLength(1);
    expect(err.some((l) => /^stopped: /.test(l))).toBe(false);
  });

  it("contract: an item-only failure prints neither a stopped: line nor record/count=failed", async () => {
    addVideo(1);
    addVideo(2);
    answers = [FAIL, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(out.some((l) => /^stopped: /.test(l))).toBe(false);
    expect([...out, ...err].some((l) => /(record|count)=failed/.test(l))).toBe(false);
  });

  it("an auth failure stops at once: exit 2 when nothing was saved, 1 after a saved row", async () => {
    addVideo(1);
    addVideo(2);
    answers = [AUTH];
    expect(await runSummarise(deps(), [])).toBe(2);
    expect(messages).toHaveLength(1);
    messages.length = 0;
    answers = [OK, AUTH];
    addVideo(3);
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(messages).toHaveLength(2);
  });

  it("a usage or rate limit stops the batch at once with exit 1 and names what was not tried", async () => {
    for (const n of [1, 2, 3]) addVideo(n);
    answers = [LIMIT, OK, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(messages).toHaveLength(1);
    expect(out).toContain("stopped: usage or rate limit (rate limit 429) not_tried=2");
    expect(stored(2)).toBeUndefined();
  });

  it("an auth stop prints not_tried", async () => {
    for (const n of [1, 2, 3]) addVideo(n);
    answers = [OK, AUTH];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(out).toContain("stopped: authentication failure not_tried=1");
  });

  it("counts a waiting video without a transcript on the empty path too", async () => {
    addVideo(1, {}, "none");
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(legacy(out)).toEqual(["summarise: 0 videos waiting no_transcript=1 exhausted=0 posts_waiting=0 posts_exhausted=0" + HDR, "No videos waiting for a summary", NOTHING_LINE]);
  });

  it("with nothing waiting prints the note and exits 0", async () => {
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(legacy(out)).toEqual(["summarise: 0 videos waiting no_transcript=0 exhausted=0 posts_waiting=0 posts_exhausted=0" + HDR, "No videos waiting for a summary", NOTHING_LINE]);
  });
});

describe("posts in the batch", () => {
  it("summarises videos first, then posts, with the post prompt and post= lines; saves the post prompt hash", async () => {
    addPost(1);
    addVideo(1);
    addPost(2);
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(calls).toEqual(["video", "post", "post"]);
    expect(out[0]).toBe("summarise: 1 videos waiting no_transcript=0 exhausted=0 posts_waiting=2 posts_exhausted=0" + HDR);
    expect(out).toContain(`post=${P(1)} verdict=watch model=claude-x-1 prompt=fedcba98 chars=${"tekst wpisu 1".length} trimmed=0 cost_usd=0.5`);
    expect(out).toContain(`video=${V(1)} verdict=watch model=claude-x-1 prompt=01234567 chars=7 trimmed=0 cost_usd=0.5`);
    expect(legacy(out)).toContain("summarise: ok=3 failed=0 exhausted=0 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
    expect(messages).toHaveLength(1);
    expect(postMessages[0]).toContain("Blog: blog.example.com");
    expect(postMessages[0]).toContain("<post>");
    expect(messages[0]).toContain("<transcript>");
    expect(postStored(1)).toMatchObject({ promptSha256: POST_SHA });
    expect(stored(1)).toMatchObject({ promptSha256: SHA });
  });

  it("with only posts waiting it does not print the empty-batch note", async () => {
    addPost(1);
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(out.join("\n")).not.toContain("No videos waiting for a summary");
    expect(out[0]).toBe("summarise: 0 videos waiting no_transcript=0 exhausted=0 posts_waiting=1 posts_exhausted=0" + HDR);
    expect(postStored(1)).toBeDefined();
  });

  it("with no videos and no posts prints the unchanged note", async () => {
    addPost(1, {}, null);
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(legacy(out)).toEqual(["summarise: 0 videos waiting no_transcript=0 exhausted=0 posts_waiting=0 posts_exhausted=0" + HDR, "No videos waiting for a summary", NOTHING_LINE]);
  });

  it("calls at most 15 posts per batch and reports the rest as posts_deferred", async () => {
    for (let n = 1; n <= 16; n++) addPost(n);
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(postMessages).toHaveLength(15);
    expect(out[0]).toContain("posts_waiting=16");
    expect(legacy(out).at(-1)).toBe("summarise: ok=15 failed=0 exhausted=0 uncounted=0 posts_deferred=1 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
    expect(postStored(16)).toBeUndefined();
  });

  it("a post item failure is a post= line, recorded under the post id", async () => {
    addPost(1);
    answers = [FAIL];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(out).toContain(`post=${P(1)} failed attempts=2 class=item reason="bad output"`);
    expect(out.some((l) => l.startsWith("video="))).toBe(false);
    expect(postFailure(1)).toMatchObject({ attempts: 1 });
  });

  it("a post reaching the attempt limit prints a post= exhausted line and is counted in the header next time", async () => {
    addPost(1);
    seedPostFailures(1, 2);
    answers = [FAIL];
    await runSummarise(deps(), []);
    expect(out).toContain(`post=${P(1)} exhausted failures=3`);
    out.length = 0;
    await runSummarise(deps(), []);
    expect(out[0]).toBe("summarise: 0 videos waiting no_transcript=0 exhausted=0 posts_waiting=0 posts_exhausted=1" + HDR);
  });

  it("rule R holds across kinds: a video environment failure is counted when a post passes", async () => {
    addVideo(1);
    addPost(1);
    answers = [ENV, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1 });
    expect(out).toContain(`video=${V(1)} counted failures=1`);
  });

  it("a post environment failure is counted as post= when a later post passes", async () => {
    addPost(1);
    addPost(2);
    answers = [ENV, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(out).toContain(`post=${P(1)} counted failures=1`);
    expect(postFailure(1)).toMatchObject({ attempts: 1 });
  });

  it("an aged post environment failure is counted at once", async () => {
    addPost(1);
    withDb((db) => db.prepare("UPDATE post_texts SET fetched_at = '2026-11-01T00:00:00Z'").run());
    answers = [ENV];
    await runSummarise(deps(), []);
    expect(out).toContain(`post=${P(1)} failed attempts=2 class=environment counted=age reason="${ENV.ok ? "" : ENV.reason}"`);
    expect(postFailure(1)).toMatchObject({ attempts: 1 });
  });

  it("three failures in a row across a video and posts stop the batch; not_tried counts posts", async () => {
    addVideo(1);
    for (const n of [1, 2, 3]) addPost(n);
    answers = [FAIL, FAIL, FAIL, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(calls).toEqual(["video", "post", "post"]);
    expect(out).toContain("stopped: 3 summaries failed in a row not_tried=1");
  });

  it("a usage limit on a post stops the batch", async () => {
    addVideo(1);
    addPost(1);
    addPost(2);
    answers = [OK, LIMIT, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(out).toContain("stopped: usage or rate limit (rate limit 429) not_tried=1");
    expect(postStored(2)).toBeUndefined();
  });
});

describe("single post id", () => {
  it("summarises a post by id and prints its JSON", async () => {
    addPost(1);
    expect(await runSummarise(deps(), [P(1)])).toBe(0);
    expect(JSON.parse(out.join("\n"))).toEqual(SUMMARY);
    expect(err.some((l) => l.startsWith(`post=${P(1)} verdict=watch`))).toBe(true);
    expect(postMessages).toHaveLength(1);
    expect(messages).toHaveLength(0);
  });

  it("a post without a stored text exits 2 and a malformed post id is a usage error", async () => {
    addPost(1, {}, null);
    expect(await runSummarise(deps(), [P(1)])).toBe(2);
    expect(err.join("\n")).toContain(P(1));
    err.length = 0;
    expect(await runSummarise(deps(), ["post-xyz"])).toBe(2);
    expect(err.join("\n")).toContain("usage: summarise");
  });
});

describe("stored failures", () => {
  it("records each failed batch attempt, announces exhaustion on the third and skips the video on the fourth", async () => {
    addVideo(1);
    for (const attempt of [1, 2, 3]) {
      out.length = 0;
      answers = [FAIL];
      expect(await runSummarise(deps(), [])).toBe(1);
      expect(failure(1)).toMatchObject({ attempts: attempt, reason: "bad output" });
      expect(out.includes(`video=${V(1)} exhausted failures=3`)).toBe(attempt === 3);
    }
    expect(legacy(out)).toContain("summarise: ok=0 failed=1 exhausted=1 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
    out.length = 0;
    messages.length = 0;
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(messages).toHaveLength(0);
    expect(out[0]).toBe("summarise: 0 videos waiting no_transcript=0 exhausted=1 posts_waiting=0 posts_exhausted=0" + HDR);
  });

  it("never records a usage or rate limit or an auth failure", async () => {
    addVideo(1);
    addVideo(2);
    answers = [LIMIT];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toBeUndefined();
    expect(failure(2)).toBeUndefined();
    answers = [AUTH];
    expect(await runSummarise(deps(), [])).toBe(2);
    expect(failure(1)).toBeUndefined();
    expect(failure(2)).toBeUndefined();
    answers = [LIMIT];
    expect(await runSummarise(deps(), [V(1)])).toBe(1);
    expect(failure(1)).toBeUndefined();
  });

  it("a streak of three item failures records nothing, and tries a never-tried newer video before an older failed one", async () => {
    for (const n of [1, 2, 3, 4]) addVideo(n);
    seedFailures(1, 1);
    answers = [FAIL, FAIL, FAIL, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(out).toContain("stopped: 3 summaries failed in a row not_tried=1");
    // The older video with a stored failure is the one left untried.
    expect(failure(1)).toMatchObject({ attempts: 1, reason: "seed" });
    for (const n of [2, 3, 4]) expect(failure(n)).toBeUndefined();
  });

  it("a success after two failures saves the summary and removes the failure row", async () => {
    addVideo(1);
    seedFailures(1, 2);
    answers = [OK];
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(stored(1)).toBeDefined();
    expect(failure(1)).toBeUndefined();
  });

  it("records nothing for a video the input lookup rejects", async () => {
    addVideo(2, { filterStatus: "too_short" });
    expect(await runSummarise(deps(), [V(2)])).toBe(2);
    expect(failure(2)).toBeUndefined();
  });

  it("a single-id failure is recorded; an exhausted video is still summarised by id and its failure row goes", async () => {
    addVideo(1);
    answers = [FAIL];
    expect(await runSummarise(deps(), [V(1)])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1, reason: "bad output" });
    seedFailures(1, 2);
    expect(failure(1)).toMatchObject({ attempts: 3 });
    messages.length = 0;
    answers = [OK];
    expect(await runSummarise(deps(), [V(1)])).toBe(0);
    expect(messages).toHaveLength(1);
    expect(stored(1)).toBeDefined();
    expect(failure(1)).toBeUndefined();
  });
});

describe("environment failures do not spend attempts (rule R)", () => {
  const counted = (n: number, k: number) => `video=${V(n)} counted failures=${k}`;

  it("three in a row stop the batch with nothing recorded and uncounted=3", async () => {
    for (const n of [1, 2, 3, 4]) addVideo(n);
    answers = [ENV, ENV, ENV, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(messages).toHaveLength(3);
    expect(out).toContain("stopped: 3 summaries failed in a row not_tried=1");
    expect(legacy(out)).toContain("summarise: ok=0 failed=3 exhausted=0 uncounted=3 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
    for (const n of [1, 2, 3, 4]) expect(failure(n)).toBeUndefined();
    expect(out.some((l) => l.includes("class=environment"))).toBe(true);
  });

  it("an environment failure is counted once a later video passes", async () => {
    addVideo(1);
    addVideo(2);
    answers = [ENV, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1, reason: ENV.ok ? "" : ENV.reason });
    expect(out.indexOf(counted(1, 1))).toBeGreaterThan(out.indexOf(out.find((l) => l.includes("verdict=watch"))!));
    expect(legacy(out)).toContain("summarise: ok=1 failed=1 exhausted=0 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });

  it("a pass followed by an environment failure at the natural end counts it", async () => {
    addVideo(1);
    addVideo(2);
    answers = [OK, ENV];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(2)).toMatchObject({ attempts: 1 });
    expect(out).toContain(counted(2, 1));
  });

  it("a lone environment failure is not counted", async () => {
    addVideo(1);
    answers = [ENV];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toBeUndefined();
    expect(legacy(out)).toContain("summarise: ok=0 failed=1 exhausted=0 uncounted=1 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });

  it("a pending environment failure is dropped at a usage limit stop; the limit is unrecorded", async () => {
    addVideo(1);
    addVideo(2);
    answers = [ENV, LIMIT];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toBeUndefined();
    expect(failure(2)).toBeUndefined();
    expect(legacy(out)).toContain("summarise: ok=0 failed=2 exhausted=0 uncounted=1 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });

  it("an item failure is counted at once and labelled class=item", async () => {
    addVideo(1);
    answers = [FAIL];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1 });
    expect(out).toContain(`video=${V(1)} failed attempts=2 class=item reason="bad output"`);
  });

  it("a pending failure that reaches the limit when counted prints exhausted", async () => {
    addVideo(1);
    addVideo(2);
    seedFailures(2, 2);
    answers = [OK, ENV];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(2)).toMatchObject({ attempts: 3 });
    expect(out).toContain(`video=${V(2)} exhausted failures=3`);
    expect(legacy(out)).toContain("summarise: ok=1 failed=1 exhausted=1 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });

  it("a single-id environment failure records nothing and exits 1; an item failure still records", async () => {
    addVideo(1);
    answers = [ENV];
    expect(await runSummarise(deps(), [V(1)])).toBe(1);
    expect(failure(1)).toBeUndefined();
    answers = [FAIL];
    expect(await runSummarise(deps(), [V(1)])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1 });
  });
});

describe("ANTHROPIC_API_KEY guard", () => {
  it("exits 2 for any value (also empty), names the variable, hides the value, opens no database", async () => {
    rmSync(join(dir, "data"), { recursive: true, force: true });
    for (const value of ["sk-secret-value", ""]) {
      err.length = 0;
      expect(await runSummarise(deps({ env: { ANTHROPIC_API_KEY: value } as unknown as NodeJS.ProcessEnv }), [])).toBe(2);
      expect(err.join("\n")).toContain("ANTHROPIC_API_KEY");
      expect(err.join("\n")).not.toContain("sk-secret-value");
      expect(existsSync(dbPath())).toBe(false);
    }
  });
});

describe("real entry point under tsx", () => {
  const tsx = join(REPO, "node_modules/.bin/tsx");
  const cli = join(REPO, "src/core/cli.ts");
  const childEnv = (extra: Record<string, string> = {}) => {
    const env = { ...process.env };
    delete env.ANTHROPIC_API_KEY;
    delete env.YOUTUBE_API_KEY;
    env.AI_DIGEST_ROOT = dir;
    return { ...env, ...extra };
  };

  it("two ids: usage line, exit 2, no database", () => {
    rmSync(join(dir, "data"), { recursive: true, force: true });
    const r = spawnSync(tsx, [cli, "summarise", V(1), V(2)], { cwd: dir, env: childEnv(), encoding: "utf8" });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("usage: summarise");
    expect(existsSync(dbPath())).toBe(false);
  }, 60_000);

  it("ANTHROPIC_API_KEY set: exit 2 and the value is not echoed", () => {
    const r = spawnSync(tsx, [cli, "summarise"], { cwd: dir, env: childEnv({ ANTHROPIC_API_KEY: "smoke-value" }), encoding: "utf8" });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("ANTHROPIC_API_KEY");
    expect(r.stdout + r.stderr).not.toContain("smoke-value");
  }, 60_000);
});

describe("stuck-video age bound (#9)", () => {
  const ageTranscript = (n: number, iso: string) =>
    withDb((db) => db.prepare("UPDATE transcripts SET last_attempt_at = ? WHERE item_id = ?").run(iso, V(n)));
  const OLD = "2026-11-03T11:59:59Z"; // 7 days + 1 s before NOW
  const EXACT = "2026-11-03T12:00:00Z";
  const JUST_UNDER = "2026-11-03T12:00:01Z";

  it("an environment failure of a video waiting 7 days or more is counted at once, in a stopped batch too", async () => {
    for (const n of [1, 2, 3, 4]) addVideo(n);
    ageTranscript(1, OLD);
    answers = [ENV, ENV, ENV, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1 });
    expect(failure(2)).toBeUndefined();
    expect(failure(3)).toBeUndefined();
    expect(out.find((l) => l.startsWith(`video=${V(1)} failed`))).toMatch(/ class=environment counted=age /);
    expect(legacy(out)).toContain("summarise: ok=0 failed=3 exhausted=0 uncounted=2 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });

  it("the edge is >= 7 days", async () => {
    addVideo(1);
    addVideo(2);
    ageTranscript(1, EXACT);
    ageTranscript(2, JUST_UNDER);
    answers = [ENV, ENV];
    await runSummarise(deps(), []);
    expect(failure(1)).toMatchObject({ attempts: 1 });
    expect(failure(2)).toBeUndefined();
  });

  it("an aged video reaching the limit prints exhausted", async () => {
    addVideo(1);
    ageTranscript(1, OLD);
    seedFailures(1, 2);
    answers = [ENV];
    await runSummarise(deps(), []);
    expect(failure(1)).toMatchObject({ attempts: 3 });
    expect(out).toContain(`video=${V(1)} exhausted failures=3`);
    expect(legacy(out).at(-1)).toBe("summarise: ok=0 failed=1 exhausted=1 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });

  it("an aged video's limit or auth failure stays uncounted", async () => {
    addVideo(1);
    ageTranscript(1, OLD);
    answers = [LIMIT];
    await runSummarise(deps(), []);
    expect(failure(1)).toBeUndefined();
    answers = [AUTH];
    await runSummarise(deps(), []);
    expect(failure(1)).toBeUndefined();
  });

  it("a single-id environment failure of an aged video records nothing", async () => {
    addVideo(1);
    ageTranscript(1, OLD);
    answers = [ENV];
    expect(await runSummarise(deps(), [V(1)])).toBe(1);
    expect(failure(1)).toBeUndefined();
  });
});

describe("database errors end one video, never the batch", () => {
  const io = () => Object.assign(new Error("disk I/O error"), { code: "SQLITE_IOERR" });
  const failing =
    (fail: (sql: string, call: number) => Error | undefined): RunSummariseDeps["openDatabase"] =>
    (path) =>
      faultyDb(openDatabase(path), fail);
  const saveFails = (upTo: number) => (sql: string, n: number) => (sql.startsWith("INSERT INTO summaries") && n <= upTo ? io() : undefined);
  const failureWriteFails = (sql: string) => (sql.startsWith("INSERT INTO summary_failures") ? io() : undefined);
  const run = (d: RunSummariseDeps) => runSummarise(d, []).catch((e: unknown) => `threw: ${String(e)}`);

  it("a throwing save is that video's environment failure; the next video is still summarised (RT-2)", async () => {
    addVideo(1);
    addVideo(2);
    answers = [OK, OK];
    expect(await run(deps({ openDatabase: failing(saveFails(1)) }))).toBe(1);
    const l = out.find((x) => x.startsWith(`video=${V(1)} failed`))!;
    expect(l).toContain("class=environment record=failed | ");
    expect(l).toContain("SQLITE_IOERR");
    expect(stored(1)).toBeUndefined();
    expect(stored(2)).toMatchObject({ summary: { verdict: "watch" } });
    expect(out.at(-1)).toMatch(/^summarise: ok=1 failed=1 /);
  });

  it("a throwing recordFailure for an item failure ends that video only (counted in the hold: count=failed)", async () => {
    addVideo(1);
    addVideo(2);
    answers = [FAIL, OK];
    expect(await run(deps({ openDatabase: failing(failureWriteFails) }))).toBe(1);
    expect(out.find((x) => x.startsWith(`video=${V(1)} count=failed`))).toContain("SQLITE_IOERR");
    expect(stored(2)).toBeDefined();
    expect(out.at(-1)).toMatch(/^summarise: ok=1 failed=1 /);
  });

  it("the same for an aged environment failure counted at once", async () => {
    addVideo(1);
    addVideo(2);
    withDb((db) => db.prepare("UPDATE transcripts SET last_attempt_at = ? WHERE item_id = ?").run("2026-11-03T11:59:59Z", V(1)));
    answers = [ENV, OK];
    expect(await run(deps({ openDatabase: failing(failureWriteFails) }))).toBe(1);
    expect(out.find((x) => x.startsWith(`video=${V(1)} count=failed`))).toContain("SQLITE_IOERR");
    expect(stored(2)).toBeDefined();
    expect(out.at(-1)).toMatch(/^summarise: ok=1 failed=1 /);
  });

  it("a throwing recordFailure inside settle prints count=failed and the batch reaches its summary (EF-5)", async () => {
    addVideo(1);
    addVideo(2);
    answers = [ENV, OK];
    expect(await run(deps({ openDatabase: failing(failureWriteFails) }))).toBe(1);
    expect(out.find((x) => x.startsWith(`video=${V(1)} count=failed`))).toContain("SQLITE_IOERR");
    expect(stored(2)).toBeDefined();
    expect(out.at(-1)).toMatch(/^summarise: ok=1 failed=1 /);
  });

  it("three throwing saves in a row stop the batch with the streak line", async () => {
    for (const n of [1, 2, 3, 4]) addVideo(n);
    answers = [OK, OK, OK, OK];
    expect(await run(deps({ openDatabase: failing(saveFails(3)) }))).toBe(1);
    expect(out).toContain("stopped: 3 summaries failed in a row not_tried=1");
    expect(stored(4)).toBeUndefined();
    expect(out.at(-1)).toMatch(/^summarise: ok=0 failed=3 /);
  });
});

describe("usage capture", () => {
  const U = (input: number, output: number, outcome: "ok" | "invalid" | "none" = "ok", attempt = 1) => ({
    measured: outcome === "none" ? ("none" as const) : ("full" as const),
    model: outcome === "none" ? null : "claude-x-1",
    input: outcome === "none" ? null : input,
    output: outcome === "none" ? null : output,
    cacheRead: outcome === "none" ? null : 0,
    cacheCreation: outcome === "none" ? null : 0,
    costUsd: outcome === "none" ? null : 0.25,
    numTurns: 1,
    durationMs: 5,
    isError: false,
    subtype: "success",
    outcome: outcome === "none" ? ("no_result" as const) : outcome,
    attempt,
  });
  const usageRows = () => {
    const db = new Database(join(dir, "data", "usage.db"), { readonly: true });
    try {
      return db.prepare("SELECT source, item_id, attempt, outcome, measured, input_tokens, model, prompt_sha256 FROM calls ORDER BY id").all() as Record<string, unknown>[];
    } finally {
      db.close();
    }
  };

  it("records every attempt of an item with its ids and puts the totals on the summary line", async () => {
    addVideo(1);
    addPost(2);
    const d = deps({
      summarise: async (_m, opts) => {
        opts?.onUsage?.(U(100, 10, "invalid", 1));
        opts?.onUsage?.(U(200, 20, "ok", 2));
        return OK;
      },
      summarisePost: async (_m, opts) => {
        opts?.onUsage?.(U(0, 0, "none", 1));
        return OK;
      },
    });
    expect(await runSummarise(d, [])).toBe(0);
    const rows = usageRows();
    expect(rows.map((r) => [r.source, r.item_id, r.attempt, r.outcome, r.measured, r.input_tokens])).toEqual([
      ["summarise", V(1), 1, "invalid", "full", 100],
      ["summarise", V(1), 2, "ok", "full", 200],
      ["summarise_post", P(2), 1, "no_result", "none", null],
    ]);
    expect(rows[0]).toMatchObject({ prompt_sha256: SHA, model: "claude-x-1" });
    expect(rows[2]).toMatchObject({ prompt_sha256: POST_SHA, model: "claude-sonnet-5-5" });
    expect(legacy(out).at(-1)).toBe("summarise: ok=2 failed=0 exhausted=0 uncounted=0 posts_deferred=0 tokens=330 cost_usd=0.5000 usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });

  const planWin = (w: "five_hour" | "seven_day", u: number) => ({ window: w, utilization: u, resetsAt: new Date("2026-11-10T15:00:00Z"), status: "allowed", origin: "unified" as const });
  const planRows = () => {
    const db = new Database(join(dir, "data", "plan.db"), { readonly: true });
    try {
      return db.prepare("SELECT source, window, utilization FROM readings ORDER BY id").all() as Record<string, unknown>[];
    } finally {
      db.close();
    }
  };

  it("stores the plan readings under their source and prints plan=<rows written>; both wrapper EREs match the line", async () => {
    addVideo(1);
    addPost(2);
    const d = deps({
      summarise: async (_m, opts) => (opts?.onPlan?.([planWin("five_hour", 0.2), planWin("seven_day", 0.3)]), OK),
      summarisePost: async (_m, opts) => (opts?.onPlan?.([planWin("five_hour", 0.25)]), OK),
    });
    expect(await runSummarise(d, [])).toBe(0);
    expect(planRows()).toEqual([
      { source: "summarise", window: "five_hour", utilization: 0.2 },
      { source: "summarise", window: "seven_day", utilization: 0.3 },
      { source: "summarise_post", window: "five_hour", utilization: 0.25 },
    ]);
    const last = out.at(-1)!;
    expect(last).toMatch(/ usage=ok plan=3 plan_events=2 plan_unparsed=0$/);
    expect(last).toMatch(new RegExp(SUMMARISE_VERDICT_WINDOW_ERE));
  });

  it("the exhausted ERE matches a real closing line ending plan=<n> and plan=record_failed", async () => {
    for (const recordPlan of [undefined, () => { throw new Error("SQLITE_BUSY"); }]) {
      withDb((db) => db.prepare("DELETE FROM summary_failures").run());
      out.length = 0;
      addVideo(3);
      seedFailures(3, 2);
      answers = [FAIL];
      const d = deps({ summarise: async (_m, opts) => (opts?.onPlan?.([planWin("five_hour", 0.2)]), FAIL), ...(recordPlan ? { recordPlan } : {}) });
      expect(await runSummarise(d, [])).toBe(1);
      const last = out.at(-1)!;
      expect(last).toMatch(recordPlan ? / plan=record_failed plan_events=1 plan_unparsed=0$/ : / plan=1 plan_events=1 plan_unparsed=0$/);
      expect(last).toMatch(new RegExp(SUMMARISE_EXHAUSTED_ERE));
    }
  });

  it("a plan write fault prints plan=record_failed, changes no outcome, and both EREs still match", async () => {
    addVideo(1);
    const d = deps({
      summarise: async (_m, opts) => (opts?.onPlan?.([planWin("five_hour", 0.2)]), OK),
      recordPlan: () => {
        throw new Error("SQLITE_BUSY");
      },
    });
    expect(await runSummarise(d, [])).toBe(0);
    expect(stored(1)).toBeDefined();
    const last = out.at(-1)!;
    expect(last).toMatch(/ usage=ok plan=record_failed plan_events=1 plan_unparsed=0$/);
    expect(last).toMatch(new RegExp(SUMMARISE_VERDICT_WINDOW_ERE));
  });

  it("counts events and unparsed windows on the closing line", async () => {
    addVideo(1);
    addPost(2);
    const d = deps({
      summarise: async (_m, opts) => (opts?.onPlan?.([planWin("five_hour", 0.2)], { unparsed: 1 }), opts?.onPlan?.([], { unparsed: 1 }), OK),
      summarisePost: async (_m, opts) => (opts?.onPlan?.([], { unparsed: 1 }), OK),
    });
    expect(await runSummarise(d, [])).toBe(0);
    const last = out.at(-1)!;
    expect(last).toMatch(/ usage=ok plan=1 plan_events=3 plan_unparsed=3$/);
    expect(planRows()).toHaveLength(1);
  });

  it("no event means plan=0 and no plan.db is created", async () => {
    addVideo(1);
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(out.at(-1)).toMatch(/ plan=0 plan_events=0 plan_unparsed=0$/);
    expect(existsSync(join(dir, "data", "plan.db"))).toBe(false);
  });

  it("an explicit id records its call and --force adds a row", async () => {
    addVideo(1);
    const d = deps({ summarise: async (_m, opts) => (opts?.onUsage?.(U(5, 5)), OK) });
    expect(await runSummarise(d, [V(1)])).toBe(0);
    expect(await runSummarise(d, [V(1), "--force"])).toBe(0);
    expect(usageRows()).toHaveLength(2);
  });

  it("a recorder that throws changes neither the exit code nor any other line; usage=record_failed once", async () => {
    for (const n of [1, 2, 3]) addVideo(n);
    const script = [OK, FAIL, OK];
    const batch = async (over: Partial<RunSummariseDeps>) => {
      out = [];
      answers = [...script];
      let i = 0;
      const d = deps({
        summarise: async (_m, opts) => {
          i += 1;
          opts?.onUsage?.(U(10 * i, 1));
          return answers.shift() ?? OK;
        },
        ...over,
      });
      const code = await runSummarise(d, []);
      return { code, out: [...out] };
    };
    const clean = await batch({});
    for (const n of [1, 2, 3]) withDb((db) => db.prepare("DELETE FROM summaries WHERE item_id = ?").run(V(n)));
    withDb((db) => db.prepare("DELETE FROM summary_failures").run());
    const faulty = await batch({ recordUsage: () => { throw new Error("SQLITE_BUSY"); } });
    expect(faulty.code).toBe(clean.code);
    const strip = (l: string) => l.replace(/ tokens=\S+ cost_usd=\S+ usage=\S+ plan=\S+ plan_events=\d+ plan_unparsed=\d+$/, "");
    expect(faulty.out.map(strip)).toEqual(clean.out.map(strip));
    expect(faulty.out.at(-1)).toMatch(/ tokens=\d+ cost_usd=\S+ usage=record_failed plan=0 plan_events=0 plan_unparsed=0$/);
    expect(faulty.out.filter((l) => l.includes("record_failed"))).toHaveLength(1);
    expect(clean.out.at(-1)).toMatch(/ usage=ok plan=0 plan_events=0 plan_unparsed=0$/);
  });

  it("a too_new usage.db is a recorder fault, not an outcome", async () => {
    addVideo(1);
    const raw = openDatabase(join(dir, "data", "usage.db"), join(REPO, "src/core/db/usage-migrations"));
    raw.pragma("user_version = 99");
    raw.close();
    const d = deps({ summarise: async (_m, opts) => (opts?.onUsage?.(U(5, 5)), OK) });
    expect(await runSummarise(d, [])).toBe(0);
    expect(out.at(-1)).toMatch(/ usage=record_failed plan=0 plan_events=0 plan_unparsed=0$/);
    expect(stored(1)).toBeDefined();
  });

  it("no measured attempt prints tokens=- cost_usd=-", async () => {
    addVideo(1);
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(legacy(out).at(-1)).toBe("summarise: ok=1 failed=0 exhausted=0 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0");
  });

  it("the nightly run never consults the pool: every item runs with usage.db far above the day pool", async () => {
    for (const n of [1, 2, 3]) addVideo(n);
    addPost(4);
    const usage = openDatabase(join(dir, "data", "usage.db"), join(REPO, "src/core/db/usage-migrations"));
    usage
      .prepare("INSERT INTO calls (at, source, model, outcome, subtype, measured, input_tokens, output_tokens, cache_read_tokens, cache_creation_tokens) VALUES (?, 'chat', 'm', 'ok', 'success', 'full', 90000000, 0, 0, 0)")
      .run(new Date().toISOString());
    usage.close();
    const d = deps({ summarise: async (_m, opts) => (opts?.onUsage?.(U(5, 5)), OK), summarisePost: async () => OK });
    expect(await runSummarise(d, [])).toBe(0);
    expect(out.at(-1)).toMatch(/^summarise: ok=4 failed=0 /);
    expect(out.join("\n")).not.toMatch(/pool|paused|refused/);
  });
});

describe("item failures are held like environment ones (OB-325)", () => {
  const ageTranscript = (n: number, iso: string) =>
    withDb((db) => db.prepare("UPDATE transcripts SET last_attempt_at = ? WHERE item_id = ?").run(iso, V(n)));

  it("three item failures in a row stop the batch and spend no attempt", async () => {
    for (const n of [1, 2, 3, 4]) addVideo(n);
    answers = [FAIL, FAIL, FAIL, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(out).toContain("stopped: 3 summaries failed in a row not_tried=1");
    for (const n of [1, 2, 3, 4]) expect(failure(n)).toBeUndefined();
    expect(out.at(-1)).toMatch(/^summarise: ok=0 failed=3 exhausted=0 uncounted=3 /);
  });

  it("an item failure followed by a pass is counted after the pass line", async () => {
    addVideo(1);
    addVideo(2);
    answers = [FAIL, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1, reason: "bad output" });
    expect(out.indexOf(`video=${V(1)} counted failures=1`)).toBeGreaterThan(out.findIndex((l) => l.includes("verdict=watch")));
  });

  it("a lone item failure at the natural end is counted although nothing passed", async () => {
    addVideo(1);
    answers = [FAIL];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1 });
    expect(out).toContain(`video=${V(1)} counted failures=1`);
  });

  it("an aged item failure in a stopped batch is counted at once (counted=age), the young ones are not", async () => {
    for (const n of [1, 2, 3, 4]) addVideo(n);
    ageTranscript(1, "2026-11-03T11:59:59Z");
    answers = [FAIL, FAIL, FAIL, OK];
    expect(await runSummarise(deps(), [])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1 });
    expect(failure(2)).toBeUndefined();
    expect(out.find((l) => l.startsWith(`video=${V(1)} failed`))).toMatch(/ class=item counted=age /);
    expect(out.at(-1)).toMatch(/ uncounted=2 /);
  });

  it("a single-id item failure is counted at once, an environment one is not", async () => {
    addVideo(1);
    answers = [FAIL];
    expect(await runSummarise(deps(), [V(1)])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1 });
    answers = [ENV];
    expect(await runSummarise(deps(), [V(1)])).toBe(1);
    expect(failure(1)).toMatchObject({ attempts: 1 });
  });
});

describe("outcome first, then the write (OB-327)", () => {
  const io = () => Object.assign(new Error("disk I/O error"), { code: "SQLITE_IOERR" });
  const saveFailsOnce = (sql: string, n: number) => (sql.startsWith("INSERT INTO summaries") && n === 1 ? io() : undefined);
  const failureWriteFails = (sql: string) => (sql.startsWith("INSERT INTO summary_failures") ? io() : undefined);

  it("a save that throws after a success prints the verdict line, then record=failed, and spends no attempt", async () => {
    addVideo(1);
    addVideo(2);
    answers = [OK, OK];
    expect(await runSummarise(deps({ openDatabase: (p) => faultyDb(openDatabase(p), saveFailsOnce) }), [])).toBe(1);
    const verdict = out.findIndex((l) => l.startsWith(`video=${V(1)} verdict=watch`));
    const record = out.findIndex((l) => l.startsWith(`video=${V(1)} failed class=environment record=failed`));
    expect(verdict).toBeGreaterThanOrEqual(0);
    expect(record).toBeGreaterThan(verdict);
    expect(failure(1)).toBeUndefined();
    expect(stored(2)).toBeDefined();
    expect(out.at(-1)).toMatch(/^summarise: ok=1 failed=1 /);
  });

  it("single id: a save that throws after a success prints the verdict line, then record=failed, exit 1 (review)", async () => {
    addVideo(1);
    answers = [OK];
    expect(await runSummarise(deps({ openDatabase: (p) => faultyDb(openDatabase(p), saveFailsOnce) }), [V(1)])).toBe(1);
    const verdict = err.findIndex((l) => l.startsWith(`video=${V(1)} verdict=watch`));
    const record = err.findIndex((l) => l.startsWith(`video=${V(1)} failed class=environment record=failed | `));
    expect(verdict).toBeGreaterThanOrEqual(0);
    expect(record).toBeGreaterThan(verdict);
    expect(err[record]).toContain("SQLITE_IOERR");
    expect(failure(1)).toBeUndefined();
    expect(out).toEqual([]);
  });

  it("an item failure whose count write throws in the hold prints count=failed and the batch goes on", async () => {
    addVideo(1);
    addVideo(2);
    answers = [FAIL, OK];
    expect(await runSummarise(deps({ openDatabase: (p) => faultyDb(openDatabase(p), failureWriteFails) }), [])).toBe(1);
    expect(out.find((l) => l.startsWith(`video=${V(1)} count=failed`))).toContain("SQLITE_IOERR");
    expect(out.some((l) => l.includes(" record=failed"))).toBe(false);
    expect(stored(2)).toBeDefined();
  });
});

describe("the summary line says what the night decided (OB-316, OB-332)", () => {
  const SKIP: SummariseOutcome = { ...OK, summary: { ...SUMMARY, verdict: "skip" } };
  const SKIM: SummariseOutcome = { ...OK, summary: { ...SUMMARY, verdict: "skim" } };
  const seedSummary = (n: number, verdict: "watch" | "skim" | "skip", createdAt: string, kind: "video" | "post" = "video") =>
    withDb((db) =>
      createSummaryStore(db).save({
        itemId: kind === "post" ? P(n) : V(n),
        summary: { ...SUMMARY, verdict },
        model: "m",
        promptSha256: SHA,
        inputChars: 1,
        trimmed: false,
        usage: null,
        costUsd: null,
        createdAt,
      }),
    );

  it("counts this run's successes by verdict and kind", async () => {
    addVideo(1);
    addVideo(2);
    addPost(1);
    answers = [SKIP, SKIP, SKIP];
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(out.at(-1)).toMatch(/ watch=0 skim=0 skip=2 post_watch=0 post_skim=0 post_skip=1 /);
  });

  it("recent_* is the stored video verdicts of the last 168 h: 6 days in, 8 days out, posts never", async () => {
    addVideo(1);
    addVideo(2);
    addVideo(3);
    addVideo(4);
    addPost(1);
    seedSummary(2, "skim", "2026-11-04T12:00:00.000Z"); // 6 days
    seedSummary(3, "skim", "2026-11-02T12:00:00.000Z"); // 8 days
    seedSummary(4, "skip", "2026-11-09T12:00:00.000Z");
    seedSummary(1, "watch", "2026-11-09T12:00:00.000Z", "post");
    answers = [SKIM];
    expect(await runSummarise(deps(), [])).toBe(0);
    // video 1 (a skim from tonight) joins video 2 (skim) and video 4 (skip); video 3 is too old; the post is not a video
    expect(out.at(-1)).toMatch(/ recent_watch=0 recent_skim=2 recent_skip=1 /);
  });

  it("an unreadable window prints dashes and changes neither the exit code nor the rest of the line", async () => {
    addVideo(1);
    answers = [OK];
    const open = (p: string) => faultyDb(openDatabase(p), (sql) => (sql.includes("GROUP BY") ? io() : undefined));
    const io = () => Object.assign(new Error("disk I/O error"), { code: "SQLITE_IOERR" });
    expect(await runSummarise(deps({ openDatabase: open }), [])).toBe(0);
    expect(out.at(-1)).toMatch(/ watch=1 skim=0 skip=0 .* recent_watch=- recent_skim=- recent_skip=- tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0$/);
  });

  it("nothing waiting prints the note and then the summary line, exit 0", async () => {
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(out[1]).toBe("No videos waiting for a summary");
    expect(out[2]).toBe(
      "summarise: ok=0 failed=0 exhausted=0 uncounted=0 posts_deferred=0 watch=0 skim=0 skip=0 post_watch=0 post_skim=0 post_skip=0 recent_watch=0 recent_skim=0 recent_skip=0 tokens=- cost_usd=- usage=ok plan=0 plan_events=0 plan_unparsed=0",
    );
  });

  it("an auth stop names the word and still prints the summary line", async () => {
    addVideo(1);
    answers = [{ ...AUTH, error: "verification_required" }];
    expect(await runSummarise(deps(), [])).toBe(2);
    expect(out).toContain("stopped: authentication failure error=verification_required not_tried=0");
    expect(out.at(-1)).toMatch(/^summarise: ok=0 failed=1 .* usage=ok plan=0 plan_events=0 plan_unparsed=0$/);
  });
});

describe("invalid stored summaries are reclaimed (OB-335)", () => {
  const corruptVideo = (n: number) =>
    withDb((db) =>
      db
        .prepare(
          `INSERT OR REPLACE INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
           VALUES (?, 'watch', '{"nope":1}', 'm', 'h', 1, 0, '2026-11-09T00:00:00Z')`,
        )
        .run(V(n)),
    );

  it("a batch re-summarises an unclaimed invalid row and stores the new verdict", async () => {
    addVideo(1);
    corruptVideo(1);
    answers = [{ ...OK, summary: { ...SUMMARY, verdict: "skim" } }];
    expect(await runSummarise(deps(), [])).toBe(0);
    expect(messages).toHaveLength(1);
    expect(stored(1)).toMatchObject({ summary: { verdict: "skim" } });
    expect(out[0]).toContain("1 videos waiting");
  });

  it("summarise <id> on an invalid row calls the summariser without --force", async () => {
    addVideo(1);
    corruptVideo(1);
    expect(await runSummarise(deps(), [V(1)])).toBe(0);
    expect(messages).toHaveLength(1);
    expect(stored(1)).toMatchObject({ summary: SUMMARY });
    expect(JSON.parse(out.join("\n"))).toEqual(SUMMARY);
  });
});

describe("wrapper seam: the closing summary line (plan-review F2)", () => {
  const summaryOf = () => out.filter((l) => l.startsWith("summarise: ok="));
  it("the real summary line matches the verdict-window ERE and the exhausted ERE only when something exhausted; the header never does", async () => {
    addVideo(1);
    answers = [{ ...OK, summary: { ...SUMMARY, verdict: "skip" } }];
    await runSummarise(deps(), []);
    const line = summaryOf()[0]!;
    const m = new RegExp(SUMMARISE_VERDICT_WINDOW_ERE).exec(line);
    expect(m, line).not.toBeNull();
    expect(m!.slice(1, 4)).toEqual(["0", "0", "1"]);
    expect(line).not.toMatch(new RegExp(SUMMARISE_EXHAUSTED_ERE));
    expect(out[0]).not.toMatch(new RegExp(SUMMARISE_VERDICT_WINDOW_ERE));
    expect(out[0]).not.toMatch(new RegExp(SUMMARISE_EXHAUSTED_ERE));
  });

  it("an exhausted item makes the summary line (not the header) match the exhausted ERE", async () => {
    addVideo(1);
    seedFailures(1, 2);
    answers = [FAIL];
    await runSummarise(deps(), []);
    const line = summaryOf()[0]!;
    expect(line).toMatch(new RegExp(SUMMARISE_EXHAUSTED_ERE));
    expect(out[0]).not.toMatch(new RegExp(SUMMARISE_EXHAUSTED_ERE));
  });

  it("a header with a queue of exhausted items and a clean summary line stays quiet", async () => {
    addVideo(1);
    addVideo(2);
    seedFailures(1, 3);
    answers = [OK];
    await runSummarise(deps(), []);
    expect(out[0]).toMatch(/ exhausted=1 /);
    expect(summaryOf()[0]!).not.toMatch(new RegExp(SUMMARISE_EXHAUSTED_ERE));
  });
});
