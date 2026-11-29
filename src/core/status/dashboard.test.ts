import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDigestStore, heldTotal } from "../db/digests";
import { closeEditionsDbs, createEditionStore, editionsDbPath, openEditionsWriter } from "../db/editions";
import { createItemStore, type NewItem } from "../db/items";
import { migrationCount, openDatabase, engineMigrationsDir, type Db } from "../db/open";
import { createPostTextStore } from "../db/post-texts";
import { clearReadOnlyHandles } from "../db/read-only";
import { resetPortalLog } from "../portal/log";
import { createSourceHealthStore } from "../db/source-health";
import { createSummaryStore } from "../db/summaries";
import { createTranscriptStore } from "../db/transcripts";
import { POST_BATCH_CAP } from "../summarise/batch";
import { engineRoot } from "./engine-root";
import { readEngineStatus } from "./dashboard";

const NOW = new Date("2026-11-13T10:00:00Z");
const YAML = `youtube:
  - handle: "@okchan"
  - handle: "@badchan"
  - handle: "@newchan"
blogs:
  - url: "https://www.blog-ok.example/feed"
  - url: "https://empty.example/feed"
  - url: "https://never.example/feed"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
let root: string;
let db: Db;
const dbFile = () => join(root, "data", "ai-digest.db");
const env = () => ({ AI_DIGEST_ROOT: root });

const addItem = (over: Partial<NewItem> & { id: string }) =>
  createItemStore(db).insertItem({
    sourceId: "@okchan",
    title: `Title ${over.id}`,
    url: `https://www.youtube.com/watch?v=${over.id}`,
    publishedAt: "2026-11-01T00:00:00Z",
    seenAt: "2026-11-07T06:00:00Z",
    kind: "video",
    durationSec: 600,
    audioLanguage: null,
    filterStatus: "accepted",
    ...over,
  });
const transcript = (id: string, status: "ok" | "blocked" | "no_captions", times = 1) => {
  for (let i = 0; i < times; i++)
    createTranscriptStore(db).recordAttempt(
      id,
      status === "ok" ? { status, mechanism: "primary", language: "en", trackKind: "manual", text: "hello", chars: 5 } : { status },
      "2026-11-10T00:00:00Z",
    );
};
const summary = (id: string, verdict: "watch" | "skim" | "skip") =>
  createSummaryStore(db).save({
    itemId: id,
    summary: { tldr: "t", whats_new: ["a"], for_whom: "f", verdict, verdict_reason: "r", highlights: [], tags: [] },
    model: "m",
    promptSha256: "h",
    inputChars: 1,
    trimmed: false,
    usage: null,
    costUsd: null,
    createdAt: "2026-11-10T01:00:00Z",
  });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "dashboard-"));
  mkdirSync(join(root, "data"), { recursive: true });
  writeFileSync(join(root, "sources.yaml"), YAML);
  db = openDatabase(dbFile());
  clearReadOnlyHandles();
});
afterEach(() => {
  clearReadOnlyHandles();
  db.close();
  rmSync(root, { recursive: true, force: true });
});

/** A database where naive counts differ from the store rules. */
function seed() {
  addItem({ id: "vidOkSum0001" }); // watch
  transcript("vidOkSum0001", "ok");
  summary("vidOkSum0001", "watch");
  addItem({ id: "vidSkim00001" });
  transcript("vidSkim00001", "ok");
  summary("vidSkim00001", "skim");
  addItem({ id: "vidExhaust01" }); // exhausted transcript
  transcript("vidExhaust01", "blocked", 3);
  addItem({ id: "vidYoungNc01", publishedAt: "2026-11-12T00:00:00Z" }); // no_captions younger than 48 h: waiting
  transcript("vidYoungNc01", "no_captions");
  addItem({ id: "vidOldNc0001" }); // no_captions old: not waiting, no_transcript in the digest
  transcript("vidOldNc0001", "no_captions");
  addItem({ id: "vidSumWait01" }); // transcript ok, no summary
  transcript("vidSumWait01", "ok");
  addItem({ id: "vidInvalid01" });
  transcript("vidInvalid01", "ok");
  db.prepare(
    `INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
     VALUES ('vidInvalid01', 'watch', '{"bad":1}', 'm', 'h', 1, 0, '2026-11-10T01:00:00Z')`,
  ).run();
  for (let i = 0; i < POST_BATCH_CAP + 2; i++) {
    const id = `post-${String(i).padStart(16, "0")}`;
    addItem({ id, kind: "post", sourceId: "https://www.blog-ok.example/feed", url: `https://blog-ok.example/p${i}` });
    createPostTextStore(db).insert({ itemId: id, origin: "feed", complete: true, text: "t", fetchedAt: "2026-11-10T00:00:00Z", detail: null });
  }
  const h = createSourceHealthStore(db);
  h.record(
    [
      { source: "@okchan", kind: "youtube", problem: null, reason: null },
      { source: "@badchan", kind: "youtube", problem: "failed", reason: "HTTP 500" },
      { source: "https://www.blog-ok.example/feed", kind: "blog", problem: null, reason: null },
      { source: "https://empty.example/feed", kind: "blog", problem: "empty", reason: "no entries" },
    ],
    "2026-11-13T05:00:00Z",
  );
}

describe("engineRoot", () => {
  it("prefers AI_DIGEST_ENGINE_ROOT, trims, and never falls back to the repo root", () => {
    expect(engineRoot({ AI_DIGEST_ENGINE_ROOT: " /a ", AI_DIGEST_ROOT: "/b" })).toBe("/a");
    expect(engineRoot({ AI_DIGEST_ROOT: " /b " })).toBe("/b");
    expect(engineRoot({})).toBeNull();
    expect(engineRoot({ AI_DIGEST_ENGINE_ROOT: "  ", AI_DIGEST_ROOT: " " })).toBeNull();
  });
});

describe("readEngineStatus", () => {
  it("returns exactly the numbers the store calls give, where naive counts differ", () => {
    seed();
    const r = readEngineStatus(env(), NOW);
    if (r.state !== "ok") throw new Error(`state ${r.state}`);
    const transcripts = createTranscriptStore(db);
    const summaries = createSummaryStore(db);
    const eligible = createDigestStore(db).eligible(NOW);
    expect(r.waiting.videos).toBe(transcripts.waitingVideos(NOW).length);
    expect(r.waiting.exhausted).toBe(transcripts.countExhausted());
    expect(r.waiting.forSummary).toBe(summaries.waitingForSummary().length);
    expect(r.waiting.noTranscript).toBe(summaries.countNoTranscript());
    expect(r.waiting.posts).toBe(summaries.waitingPosts().length);
    expect(r.waiting.postsDeferred).toBe(2);
    expect(r.held.total).toBe(heldTotal(eligible.held));
    expect(r.held.oldest).toBe(eligible.oldestHeld);
    // The naive count (accepted videos without an ok transcript) really differs from the store's waiting count.
    const naive = (db.prepare(`SELECT count(*) AS n FROM items i LEFT JOIN transcripts t ON t.item_id = i.id
      WHERE i.kind = 'video' AND (t.item_id IS NULL OR t.status <> 'ok')`).get() as { n: number }).n;
    expect(naive).not.toBe(r.waiting.videos);
    expect(r.counts).toMatchObject({ watch: 1, skim: 1, skip: 0 });
    expect(r.counts.withoutVerdict).toBe(r.held.total + eligible.ready.filter((x) => x.section === "no_transcript").length);
    expect(r.counts.total).toBe(r.counts.watch + r.counts.skim + r.counts.skip + r.counts.withoutVerdict);
  });

  it("an invalid summary with spent retries leaves the unreadable count; an exhausted invalid post has no verdict (OB-335)", () => {
    const BAD = `INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
       VALUES (?, 'watch', '{"verdict":"watch","bad":1}', 'm', 'h', 1, 0, '2026-11-10T01:00:00Z')`;
    addItem({ id: "vidInvalid01" });
    transcript("vidInvalid01", "ok");
    db.prepare(BAD).run("vidInvalid01");
    const post = "post-00000000000000b1";
    addItem({ id: post, kind: "post", sourceId: "https://www.blog-ok.example/feed", url: "https://blog-ok.example/b1" });
    createPostTextStore(db).insert({ itemId: post, origin: "feed", complete: true, text: "t", fetchedAt: "2026-11-10T00:00:00Z", detail: null });
    db.prepare(BAD).run(post);
    const read = () => {
      const r = readEngineStatus(env(), NOW);
      if (r.state !== "ok") throw new Error(`state ${r.state}`);
      return r;
    };
    expect(read().counts).toMatchObject({ invalid: 2, watch: 0, withoutVerdict: 0 });
    const store = createSummaryStore(db);
    for (let i = 0; i < 3; i++) {
      store.recordFailure("vidInvalid01", "r", "2026-11-10T02:00:00Z");
      store.recordFailure(post, "r", "2026-11-10T02:00:00Z");
    }
    expect(read().counts).toMatchObject({ invalid: 0, watch: 0, skim: 0, skip: 0, withoutVerdict: 2 });
  });

  it("joins sources.yaml with source_health: ok, failed, empty, never-checked", () => {
    seed();
    const r = readEngineStatus(env(), NOW);
    if (r.state !== "ok") throw new Error("not ok");
    const by = Object.fromEntries(r.sources.map((s) => [s.source, s]));
    expect(by["@okchan"]).toMatchObject({ kind: "youtube", state: "ok", label: "@okchan" });
    expect(by["@badchan"]).toMatchObject({ state: "failed", reason: "HTTP 500" });
    expect(by["@newchan"]).toMatchObject({ state: "never" });
    expect(by["https://www.blog-ok.example/feed"]).toMatchObject({ kind: "blog", state: "ok", label: "blog-ok.example" });
    expect(by["https://empty.example/feed"]).toMatchObject({ state: "empty" });
    expect(by["https://never.example/feed"]).toMatchObject({ state: "never" });
  });

  it("never writes: the engine file is byte-identical at its version after 20 reads", () => {
    seed();
    db.close();
    const sha = () => createHash("sha256").update(readFileSync(dbFile())).digest("hex");
    const raw = new Database(dbFile(), { readonly: true });
    const version = raw.pragma("user_version", { simple: true });
    raw.close();
    const before = sha();
    for (let i = 0; i < 20; i++) expect(readEngineStatus(env(), NOW).state).toBe("ok");
    expect(sha()).toBe(before);
    const after = new Database(dbFile(), { readonly: true });
    expect(after.pragma("user_version", { simple: true })).toBe(version);
    after.close();
    db = openDatabase(dbFile());
  });

  it("is unavailable when not configured, with no database, with a newer file or without sources.yaml", () => {
    seed();
    expect(readEngineStatus({}, NOW)).toMatchObject({ state: "unavailable", reason: "not_configured" });
    rmSync(join(root, "sources.yaml"));
    expect(readEngineStatus(env(), NOW)).toMatchObject({ state: "unavailable", reason: "sources_ENOENT" });
    writeFileSync(join(root, "sources.yaml"), YAML);
    db.pragma(`user_version = ${migrationCount(engineMigrationsDir) + 1}`);
    expect(readEngineStatus(env(), NOW)).toMatchObject({ state: "unavailable", reason: "DB_TOO_NEW" });
    const empty = mkdtempSync(join(tmpdir(), "dashboard-empty-"));
    writeFileSync(join(empty, "sources.yaml"), YAML);
    expect(readEngineStatus({ AI_DIGEST_ROOT: empty }, NOW)).toMatchObject({ state: "unavailable", reason: "SQLITE_CANTOPEN" });
    expect(existsSync(join(empty, "data"))).toBe(false);
    rmSync(empty, { recursive: true, force: true });
  });

  it("reports the latest digest", () => {
    seed();
    createDigestStore(db).saveDigest("2026-W45", "digest/2026-W45.md", new Date("2026-11-08T06:00:00Z"));
    const r = readEngineStatus(env(), NOW);
    if (r.state !== "ok") throw new Error("not ok");
    expect(r.lastDigest).toMatchObject({ week: "2026-W45", builtAt: "2026-11-08T06:00:00.000Z", sentAt: null });
  });

  describe("editions", () => {
    afterEach(() => closeEditionsDbs());
    const edition = (label: string, built: string, sent?: string) => {
      const store = createEditionStore(openEditionsWriter(root));
      store.saveBuilt(label, `digest/${label}.md`, new Date(built));
      if (sent) store.markSent(label, new Date(sent));
    };

    it("with no editions store falls back to the week row and creates nothing", () => {
      seed();
      createDigestStore(db).saveDigest("2026-W45", "digest/2026-W45.md", new Date("2026-11-08T06:00:00Z"));
      const r = readEngineStatus(env(), NOW);
      if (r.state !== "ok") throw new Error("not ok");
      expect(r.lastDigest).toMatchObject({ week: "2026-W45", edition: null, slot: null });
      expect(r.tuesday).toBe(false);
      expect(existsSync(editionsDbPath(root))).toBe(false);
    });

    it("reports the latest edition with its send state and the Tuesday flag", () => {
      seed();
      createDigestStore(db).saveDigest("2026-W45", "digest/2026-W45.md", new Date("2026-11-06T06:00:00Z"));
      edition("2026-W46-2", "2026-11-10T05:00:00Z", "2026-11-10T05:05:00Z");
      const r = readEngineStatus(env(), NOW);
      if (r.state !== "ok") throw new Error("not ok");
      expect(r.lastDigest).toMatchObject({
        week: "2026-W46",
        edition: "2026-W46-2",
        slot: 2,
        sentAt: "2026-11-10T05:05:00.000Z",
        send: { kind: "sent" },
      });
      expect(r.tuesday).toBe(true);
    });

    it("shows the Friday edition as unsent once it exists after a sent Tuesday one", () => {
      seed();
      edition("2026-W46-2", "2026-11-10T05:00:00Z", "2026-11-10T05:05:00Z");
      edition("2026-W46-5", "2026-11-13T05:00:00Z");
      const r = readEngineStatus(env(), NOW);
      if (r.state !== "ok") throw new Error("not ok");
      expect(r.lastDigest).toMatchObject({ edition: "2026-W46-5", slot: 5, sentAt: null, send: { kind: "unsent" } });
    });

    it("a Friday-only store does not announce Tuesday", () => {
      seed();
      edition("2026-W46-5", "2026-11-13T05:00:00Z");
      const r = readEngineStatus(env(), NOW);
      if (r.state !== "ok") throw new Error("not ok");
      expect(r.tuesday).toBe(false);
    });

    it("an unreadable editions store falls back to the week row with no edition claim", () => {
      seed();
      createDigestStore(db).saveDigest("2026-W45", "digest/2026-W45.md", new Date("2026-11-08T06:00:00Z"));
      writeFileSync(editionsDbPath(root), "not a database, long enough to be read as a header ........");
      const r = readEngineStatus(env(), NOW);
      if (r.state !== "ok") throw new Error("not ok");
      expect(r.lastDigest).toMatchObject({ week: "2026-W45", edition: null, slot: null });
      expect(r.tuesday).toBe(false);
    });
  });

  it("reads data/sources.yaml over the root file, and names an invalid one without falling back", () => {
    seed();
    writeFileSync(join(root, "data", "sources.yaml"), "youtube: [unterminated\n");
    expect(readEngineStatus(env(), NOW)).toEqual({ state: "unavailable", reason: "sources_invalid" });
    writeFileSync(join(root, "data", "sources.yaml"), YAML);
    rmSync(join(root, "sources.yaml"));
    expect(readEngineStatus(env(), NOW)).toMatchObject({ state: "ok" });
  });

  it("names an unparsable sources.yaml sources_invalid", () => {
    seed();
    writeFileSync(join(root, "sources.yaml"), "youtube: [unterminated\n");
    expect(readEngineStatus(env(), NOW)).toEqual({ state: "unavailable", reason: "sources_invalid" });
  });

  it("repeats the same engine_db line after 60 s, not before", () => {
    seed();
    db.pragma(`user_version = ${migrationCount(engineMigrationsDir) + 1}`);
    resetPortalLog();
    const lines: string[] = [];
    let clock = NOW.getTime();
    const log = { now: () => new Date(clock), logError: (l: string) => void lines.push(l) };
    readEngineStatus(env(), NOW, { log });
    readEngineStatus(env(), NOW, { log });
    expect(lines).toEqual(["portal: engine_db=unavailable code=DB_TOO_NEW"]);
    clock += 61_000;
    readEngineStatus(env(), NOW, { log });
    expect(lines).toHaveLength(2);
  });
});
