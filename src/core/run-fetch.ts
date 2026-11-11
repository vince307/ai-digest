import { join } from "node:path";
import { fatalLine } from "./fatal";
import { collect, type ChannelReport, type CollectReport } from "./collect";
import { loadSources } from "./config/sources";
import { createItemStore } from "./db/items";
import { openDatabase, type Db } from "./db/open";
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

/** Exit codes: 0 all channels ok, 1 at least one channel failed, 2 nothing ran. */
export async function runFetch(deps: RunFetchDeps): Promise<number> {
  let report: CollectReport;
  try {
    // Config and key are checked before the database is touched: a keyless run has no side effects.
    const sources = loadSources(join(deps.root, "sources.yaml"));
    const apiKey = deps.env.YOUTUBE_API_KEY?.trim();
    if (!apiKey) {
      deps.err("YOUTUBE_API_KEY is missing or empty; set it in .env (see .env.example)");
      return 2;
    }
    const db = deps.openDatabase(join(deps.root, "data", "ai-digest.db"));
    try {
      const log = { info: deps.out, warn: deps.err };
      report = await collect({
        sources,
        client: createYouTubeClient({ apiKey, fetch: deps.fetch }),
        store: createItemStore(db),
        cache: createChannelCache(join(deps.root, "data", "channels.json"), deps.err),
        now: deps.now,
        log,
      });
    } finally {
      db.close();
    }
  } catch (err) {
    deps.err(fatalLine(err));
    return 2;
  }

  const failed = report.channels.filter((c): c is Extract<ChannelReport, { status: "failed" }> => c.status === "failed");
  const added = report.channels.reduce((n, c) => n + (c.status === "ok" ? c.added : 0), 0);
  const accepted = report.channels.reduce((n, c) => n + (c.status === "ok" ? c.accepted : 0), 0);
  const total = report.channels.length;
  const truncated = report.channels.filter((c) => c.status === "ok" && c.truncated).length;
  deps.out(
    `${total - failed.length}/${total} channels ok, ${failed.length} failed; ${added} new (${accepted} accepted) truncated=${truncated}`,
  );
  if (failed.length > 0) return 1;
  if (added === 0) deps.out("No new videos");
  return 0;
}
