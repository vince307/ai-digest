// Test-only seed for the item read model (store, status and query tests). Never imported by product code.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDigestStore } from "../db/digests";
import { createItemStore, type NewItem } from "../db/items";
import { engineMigrationsDir, openDatabase, type Db } from "../db/open";
import { createPostTextStore } from "../db/post-texts";
import { createSummaryStore } from "../db/summaries";
import { createTranscriptStore } from "../db/transcripts";
import type { Summary } from "../summarise/schema";

export const NOW = new Date("2026-11-13T10:00:00Z");
export const FEED = "https://blog-ok.example/feed";
export const YAML = `youtube:
  - handle: "@okchan"
  - handle: "@other"
blogs:
  - url: "${FEED}"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
export const migrationsDir = engineMigrationsDir;

export interface Seeded {
  root: string;
  db: Db;
  dbFile: string;
}

export function makeRoot(): { root: string; dbFile: string } {
  const root = mkdtempSync(join(tmpdir(), "item-browse-"));
  mkdirSync(join(root, "data"), { recursive: true });
  writeFileSync(join(root, "sources.yaml"), YAML);
  writeFileSync(join(root, "data", "channels.json"), JSON.stringify({ "@okchan": { channelId: "UCokchan", uploadsPlaylistId: "UUokchan" } }));
  return { root, dbFile: join(root, "data", "ai-digest.db") };
}

export const sum = (verdict: "watch" | "skim" | "skip", over: Partial<Summary> = {}): Summary => ({
  tldr: "Krótko o rzeczy",
  whats_new: ["nowość"],
  for_whom: "dla każdego",
  verdict,
  verdict_reason: "powód",
  highlights: [],
  tags: [],
  ...over,
});

export function itemFor(db: Db) {
  const items = createItemStore(db);
  const transcripts = createTranscriptStore(db);
  const summaries = createSummaryStore(db);
  const add = (over: Partial<NewItem> & { id: string }) =>
    items.insertItem({
      sourceId: "UCokchan",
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
  const transcript = (id: string, status: "ok" | "blocked" | "no_captions", times = 1, text = "hello") => {
    for (let i = 0; i < times; i++)
      transcripts.recordAttempt(
        id,
        status === "ok" ? { status, mechanism: "primary", language: "en", trackKind: "manual", text, chars: text.length } : { status },
        "2026-11-10T00:00:00Z",
      );
  };
  const summarise = (id: string, s: Summary) =>
    summaries.save({
      itemId: id,
      summary: s,
      model: "m",
      promptSha256: "h",
      inputChars: 1,
      trimmed: false,
      usage: null,
      costUsd: null,
      createdAt: "2026-11-10T01:00:00Z",
    });
  const text = (id: string, complete: boolean, body = "treść wpisu") =>
    createPostTextStore(db).insert({ itemId: id, origin: "feed", complete, text: body, fetchedAt: "2026-11-10T00:00:00Z", detail: null });
  const claim = (week: string, id: string, section: "summary" | "no_transcript" | "post") => {
    const digests = createDigestStore(db);
    digests.saveDigest(week, `digest/${week}.md`, NOW);
    digests.claim(week, [{ id, section }], NOW);
  };
  return { add, transcript, summarise, text, claim, summaries };
}

export const IDS = {
  ready: "vidReady0001",
  skim: "vidSkim00001",
  oldWeek: "vidOldWeek01",
  skip: "vidSkip00001",
  invalid: "vidInvalid01",
  ncOld: "vidNcOld0001",
  ncYoung: "vidNcYoung01",
  blockedUnder: "vidBlockUnd01",
  blockedAt: "vidBlockAt001",
  failed: "vidFailed001",
  gone: "vidGone00001",
  other: "vidOther0001",
  pending: "vidPending001",
  short: "vidShort0001",
  postPartial: "post-0123456789abcdef",
  postFull: "post-fedcba9876543210",
  postWait: "post-00000000000000aa",
} as const;

export const ACCEPTED = 15;
export const TRANSCRIPT_ONLY_WORD = "sekretnyzwrot";

/** Every state of the plan: ready (three verdicts), invalid, no transcript, summary failed, waiting, claimed weeks, removed source. */
export function seedItems(db: Db): void {
  const { add, transcript, summarise, text, claim, summaries } = itemFor(db);
  add({ id: IDS.ready, title: "Łańcuch dostaw agentów", publishedAt: "2026-11-10T00:00:00Z" });
  transcript(IDS.ready, "ok", 1, `pełny tekst ${TRANSCRIPT_ONLY_WORD}`);
  summarise(IDS.ready, sum("watch", { tldr: "Krótko o łańcuchu", tags: ["agents", "mcp"], highlights: [{ t: "01:05", note: "moment" }] }));
  claim("2026-W45", IDS.ready, "summary");
  add({ id: IDS.skim, publishedAt: "2026-11-09T00:00:00Z" });
  transcript(IDS.skim, "ok");
  summarise(IDS.skim, sum("skim", { tags: ["agents"] }));
  claim("2026-W46", IDS.skim, "summary");
  add({ id: IDS.oldWeek, publishedAt: "2025-12-20T00:00:00Z" });
  transcript(IDS.oldWeek, "ok");
  summarise(IDS.oldWeek, sum("skip", { tags: ["stare"] }));
  claim("2025-W52", IDS.oldWeek, "summary");
  add({ id: IDS.skip, title: "Zero 100% pewne a_b", publishedAt: "2026-11-08T00:00:00Z" });
  transcript(IDS.skip, "ok");
  summarise(IDS.skip, sum("skip", { tldr: "100% pewne a_b" }));
  add({ id: IDS.invalid, publishedAt: "2026-11-07T00:00:00Z" });
  transcript(IDS.invalid, "ok");
  db.prepare(
    `INSERT INTO summaries (item_id, verdict, json, model, prompt_sha256, input_chars, trimmed, created_at)
     VALUES (?, 'watch', '{"verdict":"watch"}', 'm', 'h', 1, 0, '2026-11-10T01:00:00Z')`,
  ).run(IDS.invalid);
  add({ id: IDS.ncOld, publishedAt: "2026-11-01T00:00:00Z" });
  transcript(IDS.ncOld, "no_captions");
  add({ id: IDS.ncYoung, publishedAt: "2026-11-12T00:00:00Z" });
  transcript(IDS.ncYoung, "no_captions");
  add({ id: IDS.blockedUnder, publishedAt: "2026-11-06T00:00:00Z" });
  transcript(IDS.blockedUnder, "blocked", 1);
  add({ id: IDS.blockedAt, publishedAt: "2026-11-05T00:00:00Z" });
  transcript(IDS.blockedAt, "blocked", 3);
  add({ id: IDS.failed, publishedAt: "2026-11-04T00:00:00Z" });
  transcript(IDS.failed, "ok");
  for (let i = 0; i < 3; i++) summaries.recordFailure(IDS.failed, "model said no", "2026-11-10T02:00:00Z");
  add({ id: IDS.gone, sourceId: "UCgone", publishedAt: "2026-11-03T00:00:00Z" });
  transcript(IDS.gone, "ok");
  summarise(IDS.gone, sum("watch"));
  add({ id: IDS.other, sourceId: "@other", publishedAt: "2026-11-02T00:00:00Z" });
  transcript(IDS.other, "ok");
  summarise(IDS.other, sum("skim"));
  add({ id: IDS.pending, filterStatus: "pending" });
  add({ id: IDS.short, filterStatus: "too_short" });
  const post = (id: string, published: string) =>
    add({ id, kind: "post", sourceId: FEED, url: `https://blog-ok.example/${id}`, publishedAt: published, durationSec: null });
  post(IDS.postPartial, "2026-11-11T00:00:00Z");
  text(IDS.postPartial, false, "fragment wpisu");
  summarise(IDS.postPartial, sum("skim", { tags: ["blogs"] }));
  post(IDS.postFull, "2026-11-10T12:00:00Z");
  text(IDS.postFull, true, "pełny wpis");
  summarise(IDS.postFull, sum("watch", { tags: ["blogs"] }));
  claim("2026-W46", IDS.postFull, "post");
  post(IDS.postWait, "2026-11-12T12:00:00Z");
  text(IDS.postWait, true);
}

export function openSeeded(): Seeded & { cleanup: () => void } {
  const { root, dbFile } = makeRoot();
  const db = openDatabase(dbFile);
  seedItems(db);
  return { root, dbFile, db, cleanup: () => db.close() };
}

/** A larger database for the timing case: `n` ready videos with distinct titles and summaries. */
export function seedMany(db: Db, n: number): void {
  const { add, summarise } = itemFor(db);
  db.transaction(() => {
    for (let i = 0; i < n; i++) {
      const id = `vidMany${String(i).padStart(5, "0")}`;
      add({ id, title: `Odcinek ${i} o agentach`, publishedAt: new Date(Date.UTC(2026, 0, 1) + i * 3600_000).toISOString() });
      summarise(id, sum(i % 3 === 0 ? "watch" : i % 3 === 1 ? "skim" : "skip", { tldr: `Opis ${i} z ogonkami żółć`, tags: [`t${i % 30}`] }));
    }
  })();
}
