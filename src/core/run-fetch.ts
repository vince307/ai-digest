import { engineDbPath, resolveSources } from "./paths";
import { join } from "node:path";
import { fatalLine } from "./fatal";
import { collectBlogs, type BlogReport } from "./collect-blogs";
import { collect, type ChannelReport, type CollectReport } from "./collect";
import { loadSources } from "./config/sources";
import { createItemStore } from "./db/items";
import { createPostTextStore } from "./db/post-texts";
import { openDatabase, type Db } from "./db/open";
import { createSourceHealthStore, type SourceCheck } from "./db/source-health";
import { createChannelCache } from "./youtube/channel-cache";
import { createYouTubeClient } from "./youtube/client";

export interface RunFetchDeps {
  /** Directory holding `.env`, `sources.yaml` and `data/`. */
  root: string;
  env: Record<string, string | undefined>;
  fetch: typeof fetch;
  now: () => Date;
  openDatabase: (path: string) => Db;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunFetchDeps(root: string): RunFetchDeps {
  return {
    root,
    env: process.env,
    fetch,
    now: () => new Date(),
    openDatabase,
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

/** Exit codes: 0 all channels and feeds ok, 1 at least one channel or feed failed, 2 nothing ran. */
export async function runFetch(deps: RunFetchDeps): Promise<number> {
  let report: CollectReport;
  let blogs: BlogReport[];
  let recordError: unknown = null;
  try {
    // Config and key are checked before the database is touched: a keyless run has no side effects.
    const sources = loadSources(resolveSources(deps.root).path);
    const apiKey = deps.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
      deps.err("YOUTUBE_API_KEY is missing or empty; set it in .env (see .env.example)");
      return 2;
    }
    const db = deps.openDatabase(engineDbPath(deps.root));
    try {
      const log = { info: deps.out, warn: deps.err };
      const store = createItemStore(db);
      report = await collect({
        sources,
        client: createYouTubeClient({ apiKey, fetch: deps.fetch }),
        store,
        cache: createChannelCache(join(deps.root, "data", "channels.json"), deps.err),
        now: deps.now,
        log,
      });
      blogs = await collectBlogs({
        sources,
        fetch: deps.fetch,
        store,
        postTexts: createPostTextStore(db),
        now: deps.now,
        log,
      });
      // The source record is written after both collectors; a failure here is reported after the summary lines.
      try {
        createSourceHealthStore(db).record(sourceChecks(report, blogs), deps.now().toISOString());
      } catch (e) {
        recordError = e;
      }
    } finally {
      db.close();
    }
  } catch (err) {
    deps.err(fatalLine(err));
    return 2;
  }

  // The blogs line comes before the channel line, which stays last (the wrapper greps both).
  const feedsFailed = blogs.filter((b) => b.status === "failed").length;
  const okFeeds = blogs.flatMap((b) => (b.status === "ok" ? [b] : []));
  const emptyFeeds = okFeeds.filter((b) => b.empty !== null).length;
  const sum = (key: "added" | "accepted" | "incomplete" | "page") => okFeeds.reduce((n, b) => n + b[key], 0);
  deps.out(
    `blogs: ${blogs.length - feedsFailed}/${blogs.length} feeds ok, ${feedsFailed} failed; ${sum("added")} new (${sum("accepted")} accepted) incomplete=${sum("incomplete")} page=${sum("page")} empty=${emptyFeeds}`,
  );

  const failed = report.channels.filter((c): c is Extract<ChannelReport, { status: "failed" }> => c.status === "failed");
  const added = report.channels.reduce((n, c) => n + (c.status === "ok" ? c.added : 0), 0);
  const accepted = report.channels.reduce((n, c) => n + (c.status === "ok" ? c.accepted : 0), 0);
  const total = report.channels.length;
  const truncated = report.channels.filter((c) => c.status === "ok" && c.truncated).length;
  deps.out(
    `${total - failed.length}/${total} channels ok, ${failed.length} failed; ${added} new (${accepted} accepted) truncated=${truncated}`,
  );
  if (recordError !== null) {
    deps.err(`source_health: record=failed | ${fatalLine(recordError)}`);
    return 2;
  }
  if (failed.length > 0 || feedsFailed > 0 || emptyFeeds > 0) return 1;
  if (added === 0) deps.out("No new videos");
  return 0;
}

function sourceChecks(report: CollectReport, blogs: BlogReport[]): SourceCheck[] {
  return [
    ...report.channels.map((c): SourceCheck => ({
      source: c.handle,
      kind: "youtube",
      problem: c.status === "failed" ? "failed" : null,
      reason: c.status === "failed" ? c.reason : null,
    })),
    ...blogs.map((b): SourceCheck => ({
      source: b.url,
      kind: "blog",
      problem: b.status === "failed" ? "failed" : b.empty !== null ? "empty" : null,
      reason: b.status === "failed" ? b.reason : b.empty,
    })),
  ];
}
