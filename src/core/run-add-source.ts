import { createGuardedFetch } from "./blogs/guarded-fetch";
import { addSource, type AddResult } from "./sources/operations";

export interface RunAddSourceDeps {
  /** Directory holding `.env`, `sources.yaml` and `data/`. */
  root: string;
  env: Record<string, string | undefined>;
  fetch: typeof fetch;
  /** Blog feed check transport; tests inject one, the default is the guarded fetch of `addSource`. */
  feedFetch?: typeof fetch;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunAddSourceDeps(root: string): RunAddSourceDeps {
  return {
    root,
    env: process.env,
    fetch,
    feedFetch: createGuardedFetch(),
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const WARNINGS: Record<string, string> = {
  duplicate_check_incomplete: "Warning: duplicate check incomplete; an existing handle could not be resolved",
  no_videos: "Warning: the channel reports no videos; it will have nothing to collect yet",
  cache_not_updated: "Warning: could not update the handle cache",
};

/** Exit codes: 0 added, 1 refused after a check, 2 nothing ran (usage, bad config, missing key, busy, transport or internal failure). */
export async function runAddSource(deps: RunAddSourceDeps, input: string | undefined): Promise<number> {
  const { err, out } = deps;
  if (!input?.trim()) {
    err("Usage: add-source <url>");
    return 2;
  }
  const result: AddResult = await addSource({ root: deps.root, env: deps.env, fetch: deps.fetch, feedFetch: deps.feedFetch ?? deps.fetch }, input);
  switch (result.status) {
    case "added":
      out(result.kind === "blog" ? `Added blog ${result.key}` : `Added ${result.key} (channel ${result.channelId})`);
      for (const w of result.warnings) err(WARNINGS[w] ?? `Warning: ${w}`);
      return 0;
    case "refused":
      err(
        result.reason === "duplicate" || result.reason === "alias" || result.reason === "no_handle"
          ? `Refused: ${result.detail}`
          : `Refused ${input.trim()}: ${result.detail}`,
      );
      return 1;
    case "unavailable":
      err("YOUTUBE_API_KEY is missing or empty; set it in .env (see .env.example)");
      return 2;
    case "temporary":
      err(`Error: ${result.detail}`);
      return 2;
    case "busy":
      err("Error: the sources store is busy; try again in a moment");
      return 2;
    case "failed":
      err(`Error: ${result.detail}`);
      return 2;
  }
}
