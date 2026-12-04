// TEST-ONLY engine root for the E2E suite and the visual gate (no product code knows about it).
// Writes a fixture `sources.yaml`, an engine database filled only through the engine's stores, and run records
// written by the engine's own `record-run` command. Everything stays under the root it is given.
// It also creates the empty manual-run spool (`manual/{requests,state}`) beside the root, where the portal finds it.
// Playwright cannot load this file (it uses `import.meta`), so `engine.seed.ts` runs it through tsx.
// Usage: tsx tests/e2e/support/engine-seed.ts <absolute root> [empty]
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  appendUserMessage,
  closeChatDbs,
  createThread,
  finishAssistantMessage,
  startAssistantMessage,
} from "../../../src/core/db/chat";
import { createDigestStore } from "../../../src/core/db/digests";
import { createItemStore, type NewItem } from "../../../src/core/db/items";
import { openDatabase } from "../../../src/core/db/open";
import { createPostTextStore } from "../../../src/core/db/post-texts";
import { createSourceHealthStore } from "../../../src/core/db/source-health";
import { createSummaryStore } from "../../../src/core/db/summaries";
import { createTranscriptStore } from "../../../src/core/db/transcripts";
import { isoWeek } from "../../../src/core/digest/week";
import {
  SEED_APP_TAG,
  SEED_CHANNEL_ID,
  SEED_CHAT,
  SEED_DAILY_REASON,
  SEED_FAILURE_REASON,
  SEED_GONE_CHANNEL_ID,
  SEED_ITEMS,
  SEED_SOURCES,
} from "./seed-constants";
import { engineDbPath } from "../../../src/core/paths";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

const YAML = `youtube:
  - handle: "${SEED_SOURCES.steady}"
  - handle: "${SEED_SOURCES.failing}"
blogs:
  - url: "${SEED_SOURCES.empty}"
  - url: "${SEED_SOURCES.never}"
  - url: "${SEED_SOURCES.removable}"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;

/** Refuses a root that is empty, relative, or inside the repo's `data/`; nothing is written before this passes. */
function assertSafeRoot(root: string): void {
  if (typeof root !== "string" || root.trim() === "") throw new Error("engine-seed: root is empty");
  if (!isAbsolute(root)) throw new Error("engine-seed: root must be absolute");
  const rel = relative(join(REPO, "data"), resolve(root));
  if (rel === "" || (!rel.startsWith("..") && !isAbsolute(rel)))
    throw new Error("engine-seed: root is inside the repo data/");
}

const iso = (d: Date) => d.toISOString();

export function seedEngineRoot(root: string, opts: { variant: "populated" | "empty" }): void {
  assertSafeRoot(root);
  mkdirSync(join(root, "data"), { recursive: true });
  writeFileSync(join(root, "sources.yaml"), YAML);
  // A reused E2E root may hold the store a removal spec wrote; the portal reads it first, so every run starts on the root file.
  rmSync(join(root, "data", "sources.yaml"), { force: true });
  rmSync(join(root, "data", "sources.yaml.lock"), { force: true });
  // A reused E2E root may hold the team notes (and sent-mail counts) of an earlier run: share.db starts absent.
  for (const f of ["share.db", "share.db-wal", "share.db-shm"]) rmSync(join(root, "data", f), { force: true });
  // Same for the settings store (S-07): prompt versions, the model and previews of an earlier run must not leak in.
  for (const f of ["settings.db", "settings.db-wal", "settings.db-shm"]) rmSync(join(root, "data", f), { force: true });
  // And the usage log (usage metering): a leftover file of an earlier suite run would count against the day pool; and the plan reading (a leftover one would make the card fresh).
  for (const f of ["usage.db", "usage.db-wal", "usage.db-shm", "plan.db", "plan.db-wal", "plan.db-shm"]) rmSync(join(root, "data", f), { force: true });
  // The guest store (guest-access): a guest of an earlier suite run must not survive the seed.
  for (const f of ["guests.db", "guests.db-wal", "guests.db-shm"]) rmSync(join(root, "data", f), { force: true });
  // The newsletter store (newsletter-signup): subscribers of an earlier suite run must not survive the seed.
  for (const f of ["newsletter.db", "newsletter.db-wal", "newsletter.db-shm"]) rmSync(join(root, "data", f), { force: true });
  // The editions store (two-weekly-editions): absent, so the dashboard shows the week row like before the slice.
  for (const f of ["editions.db", "editions.db-wal", "editions.db-shm"]) rmSync(join(root, "data", f), { force: true });
  // The demo store (demo-account): contacts, links and limits of an earlier suite run must not survive the seed.
  for (const f of ["demo.db", "demo.db-wal", "demo.db-shm"]) rmSync(join(root, "data", f), { force: true });
  // The handle cache the engine writes; the portal maps a video's channel id to the handle through it.
  writeFileSync(
    join(root, "data", "channels.json"),
    JSON.stringify({ [SEED_SOURCES.steady]: { channelId: SEED_CHANNEL_ID, uploadsPlaylistId: "UUe2esteady" } }),
  );
  // The manual-run spool (S-08) sits beside the root, where the portal finds it without a variable: an empty, idle one.
  const spool = join(dirname(resolve(root)), "manual");
  for (const d of ["requests", "state"]) {
    rmSync(join(spool, d), { recursive: true, force: true });
    mkdirSync(join(spool, d), { recursive: true });
  }
  const db = openDatabase(engineDbPath(root));
  try {
    if (opts.variant === "empty") return;
    const now = new Date();
    const published = iso(new Date(now.getTime() - 3 * 86_400_000));
    const seen = iso(new Date(now.getTime() - 2 * 86_400_000));
    const items = createItemStore(db);
    const transcripts = createTranscriptStore(db);
    const summaries = createSummaryStore(db);
    const video = (id: string): NewItem => ({
      id,
      sourceId: SEED_CHANNEL_ID,
      title: `E2E video ${id}`,
      url: `https://www.youtube.com/watch?v=${id}`,
      publishedAt: published,
      seenAt: seen,
      kind: "video",
      durationSec: 600,
      audioLanguage: null,
      filterStatus: "accepted",
    });
    const okTranscript = {
      status: "ok",
      mechanism: "primary",
      language: "en",
      trackKind: "manual",
      text: "hello",
      chars: 5,
    } as const;
    const summary = (itemId: string, verdict: "watch" | "skim") =>
      summaries.save({
        itemId,
        summary: { tldr: "t", whats_new: ["a"], for_whom: "f", verdict, verdict_reason: "r", highlights: [], tags: [] },
        model: "e2e",
        promptSha256: "e2e",
        inputChars: 1,
        trimmed: false,
        usage: null,
        costUsd: null,
        createdAt: seen,
      });
    for (const id of ["e2eVidWatch1", "e2eVidSkim01"]) {
      items.insertItem(video(id));
      transcripts.recordAttempt(id, okTranscript, seen);
    }
    summary("e2eVidWatch1", "watch");
    summary("e2eVidSkim01", "skim");
    items.insertItem(video("e2eVidSumWt1")); // transcript ok, summary waiting
    transcripts.recordAttempt("e2eVidSumWt1", okTranscript, seen);
    items.insertItem(video("e2eVidTrWait")); // no transcript yet
    items.insertItem(video("e2eVidBlockd")); // blocked once: waiting, under the attempt limit
    transcripts.recordAttempt("e2eVidBlockd", { status: "blocked" }, seen);

    // Item variants for the list and the detail page, all through the engine's stores.
    const day = 86_400_000;
    const digests = createDigestStore(db);
    const thisWeek = isoWeek(new Date(now.getTime() - 7 * day)).label;
    const lastYear = isoWeek(new Date(now.getTime() - 400 * day)).label;
    const save = (itemId: string, tldr: string, verdict: "watch" | "skim" | "skip", tags: string[]) =>
      summaries.save({
        itemId,
        summary: {
          tldr,
          whats_new: ["Pierwsza nowość", "Druga nowość"],
          for_whom: "Dla osób piszących agentów",
          verdict,
          verdict_reason: `Powód: ${verdict}`,
          highlights: [{ t: "01:05", note: "Ważny moment" }],
          tags,
        },
        model: "e2e",
        promptSha256: "e2e",
        inputChars: 1,
        trimmed: false,
        usage: null,
        costUsd: null,
        createdAt: seen,
      });
    const vid = (over: Partial<NewItem> & { id: string }) => items.insertItem({ ...video(over.id), ...over });
    const post = (id: string, title: string) =>
      items.insertItem({
        ...video(id),
        kind: "post",
        sourceId: SEED_SOURCES.never,
        title,
        url: `https://fresh.e2e.invalid/${id}`,
        durationSec: null,
      });
    vid({ id: SEED_ITEMS.claimedThisYear.id, title: SEED_ITEMS.claimedThisYear.title });
    transcripts.recordAttempt(SEED_ITEMS.claimedThisYear.id, okTranscript, seen);
    save(SEED_ITEMS.claimedThisYear.id, SEED_ITEMS.diacriticsTldr, "watch", [SEED_ITEMS.tagA, SEED_ITEMS.tagB]);
    digests.saveDigest(thisWeek, `digest/${thisWeek}.md`, now);
    digests.claim(thisWeek, [{ id: SEED_ITEMS.claimedThisYear.id, section: "summary" }], now);
    vid({
      id: SEED_ITEMS.claimedLastYear.id,
      title: SEED_ITEMS.claimedLastYear.title,
      publishedAt: iso(new Date(now.getTime() - 400 * day)),
    });
    transcripts.recordAttempt(SEED_ITEMS.claimedLastYear.id, okTranscript, seen);
    save(SEED_ITEMS.claimedLastYear.id, "Stary materiał", "skip", [SEED_ITEMS.tagB]);
    digests.saveDigest(lastYear, `digest/${lastYear}.md`, now);
    digests.claim(lastYear, [{ id: SEED_ITEMS.claimedLastYear.id, section: "summary" }], now);
    post(SEED_ITEMS.postPartial.id, SEED_ITEMS.postPartial.title);
    createPostTextStore(db).insert({
      itemId: SEED_ITEMS.postPartial.id,
      origin: "feed",
      complete: false,
      text: "Fragment wpisu z feedu.",
      fetchedAt: seen,
      detail: null,
    });
    save(SEED_ITEMS.postPartial.id, "Wpis o agentach", "skim", [SEED_ITEMS.tagA]);
    vid({ id: SEED_ITEMS.exhausted.id, title: SEED_ITEMS.exhausted.title });
    transcripts.recordAttempt(SEED_ITEMS.exhausted.id, okTranscript, seen);
    for (let i = 0; i < 3; i++) summaries.recordFailure(SEED_ITEMS.exhausted.id, "model said no", seen);
    vid({
      id: SEED_ITEMS.noCaptionsOld.id,
      title: SEED_ITEMS.noCaptionsOld.title,
      publishedAt: iso(new Date(now.getTime() - 9 * day)),
    });
    transcripts.recordAttempt(SEED_ITEMS.noCaptionsOld.id, { status: "no_captions" }, seen);
    vid({ id: SEED_ITEMS.gone.id, title: SEED_ITEMS.gone.title, sourceId: SEED_GONE_CHANNEL_ID });
    transcripts.recordAttempt(SEED_ITEMS.gone.id, okTranscript, seen);
    save(SEED_ITEMS.gone.id, "Źródło usunięte z konfiguracji", "skim", [SEED_ITEMS.tagB]);

    createSourceHealthStore(db).record(
      [
        { source: SEED_SOURCES.steady, kind: "youtube", problem: null, reason: null },
        { source: SEED_SOURCES.failing, kind: "youtube", problem: "failed", reason: SEED_FAILURE_REASON },
        { source: SEED_SOURCES.empty, kind: "blog", problem: "empty", reason: "no entries" },
      ],
      iso(new Date(now.getTime() - 3_600_000)),
    );
  } finally {
    db.close();
  }

  if (opts.variant === "populated") {
    // One saved thread (question + complete answer) on the item with no transcript, written through the chat store.
    const env = { AI_DIGEST_ROOT: root };
    try {
      const at = new Date();
      const threadId = createThread(env, SEED_ITEMS.noCaptionsOld.id, SEED_CHAT.threadTitle, at);
      const q = appendUserMessage(env, threadId, SEED_CHAT.savedQuestion, at);
      const a = startAssistantMessage(env, threadId, q, "e2e-fake", at);
      finishAssistantMessage(env, a, "complete", null, SEED_CHAT.savedAnswer, at);
    } finally {
      closeChatDbs();
    }
  }

  const t = Math.floor(Date.now() / 1000);
  const tag = SEED_APP_TAG;
  const record = (args: string[]) =>
    execFileSync("pnpm", ["exec", "tsx", "src/core/cli.ts", "record-run", "--tag", tag, ...args], {
      cwd: REPO,
      env: { ...process.env, AI_DIGEST_ROOT: root },
      stdio: "pipe",
    });
  record([
    ...["--mode", "daily", "--started", String(t - 7200), "--ended", String(t - 7000), "--exit", "1", "--alert", "yes"],
    ...[
      "--reasons",
      SEED_DAILY_REASON,
      "--step",
      "fetch:0:12",
      "--step",
      "transcripts:1:30",
      "--step",
      "build-digest:0:0:skipped",
    ],
  ]);
  // The Friday run is read as the Friday slot only on a Friday to Sunday (Tuesday to Thursday is the Tuesday slot):
  // the latest Friday 10:00 UTC at least 9 days back, so the run is stale (limit 8 days) on any weekday.
  const fridayRun = (() => {
    const d = new Date((t - 9 * 86_400) * 1000);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() - 5 + 7) % 7));
    d.setUTCHours(10, 0, 0, 0);
    return Math.floor(d.getTime() / 1000);
  })();
  record([
    ...[
      "--mode",
      "friday",
      "--started",
      String(fridayRun),
      "--ended",
      String(fridayRun + 100),
      "--exit",
      "0",
    ],
    ...["--step", "send:0:4"],
  ]);
  record([
    ...["--mode", "check", "--started", String(t - 600), "--ended", String(t - 590), "--exit", "1"],
    ...["--reasons", "timer-off", "--step", "check:1:10"],
  ]);
}

if (process.argv[1]?.endsWith("engine-seed.ts")) {
  try {
    seedEngineRoot(process.argv[2] ?? "", { variant: process.argv[3] === "empty" ? "empty" : "populated" });
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(2);
  }
}
