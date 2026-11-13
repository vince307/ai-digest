// TEST-ONLY engine root for the E2E suite and the visual gate (no product code knows about it).
// Writes a fixture `sources.yaml`, an engine database filled only through the engine's stores, and run records
// written by the engine's own `record-run` command. Everything stays under the root it is given.
// Playwright cannot load this file (it uses `import.meta`), so `engine.seed.ts` runs it through tsx.
// Usage: tsx tests/e2e/support/engine-seed.ts <absolute root> [empty]
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createItemStore, type NewItem } from "../../../src/core/db/items";
import { openDatabase } from "../../../src/core/db/open";
import { createSourceHealthStore } from "../../../src/core/db/source-health";
import { createSummaryStore } from "../../../src/core/db/summaries";
import { createTranscriptStore } from "../../../src/core/db/transcripts";
import { SEED_APP_TAG, SEED_DAILY_REASON, SEED_FAILURE_REASON, SEED_SOURCES } from "./seed-constants";
import { engineDbPath } from "../../../src/core/paths";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

const YAML = `youtube:
  - handle: "${SEED_SOURCES.steady}"
  - handle: "${SEED_SOURCES.failing}"
blogs:
  - url: "${SEED_SOURCES.empty}"
  - url: "${SEED_SOURCES.never}"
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
      sourceId: SEED_SOURCES.steady,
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
  record([
    ...["--mode", "friday", "--started", String(t - 86_400), "--ended", String(t - 86_300), "--exit", "0"],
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
