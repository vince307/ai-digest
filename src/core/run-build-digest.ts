import { join } from "node:path";
import { writeFileAtomic } from "./fs-atomic";
import { openDatabase, type Db } from "./db/open";
import { createDigestStore, heldTotal } from "./db/digests";
import { createSourceHealthStore } from "./db/source-health";
import { isoWeek } from "./digest/week";
import { renderDigest } from "./digest/render";
import { scrubUserinfo } from "./transcripts/types";
import { engineDbPath } from "./paths";
import { describeError } from "./fatal";
import { channelLabels } from "./summarise/input";

export interface RunBuildDigestDeps {
  root: string;
  openDatabase: (path: string) => Db;
  now: () => Date;
  channels: () => Map<string, string>;
  writeFile: (path: string, text: string) => void;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunBuildDigestDeps(root: string): RunBuildDigestDeps {
  return {
    root,
    openDatabase,
    now: () => new Date(),
    channels: () => channelLabels(join(root, "data", "channels.json")),
    writeFile: writeFileAtomic,
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const USAGE = "usage: build-digest";

/** Exit codes: 0 file written and nothing skipped, 1 file written but an item was skipped, 2 nothing written. */
export function runBuildDigest(deps: RunBuildDigestDeps, args: string[]): number {
  if (args.length > 0) {
    deps.err(USAGE);
    return 2;
  }
  let db: Db;
  try {
    db = deps.openDatabase(engineDbPath(deps.root));
  } catch (err) {
    deps.err(describeError(err));
    return 2;
  }
  try {
    const store = createDigestStore(db);
    const now = deps.now();
    const week = isoWeek(now);
    const relPath = `digest/${week.label}.md`;
    const labels = deps.channels();

    const build = db.transaction(() => {
      // A sent or sending week is closed: its claims, file and built_at stay as they are.
      const existing = store.digest(week.label);
      if (existing && (existing.sentAt != null || existing.sendStartedAt != null)) return existing;
      const eligible = store.eligible(now);
      store.saveDigest(week.label, relPath, now);
      store.claim(week.label, eligible.ready, now);
      const entries = store.entries(week.label);
      const sources = createSourceHealthStore(db).failing(store.previousBuiltAt(week.label));
      const { text, counts, unreadableIds } = renderDigest({ week: week.week, buildDate: now, entries, labels, sources });
      deps.writeFile(join(deps.root, relPath), text);
      return { eligible, entries, counts, sources, unreadableIds };
    });
    const built = build.immediate();
    if ("sendStartedAt" in built) {
      // Closed week: sent, or a send started whose outcome was never confirmed (`send` reports it).
      deps.out(
        built.sentAt != null
          ? `build-digest: week=${week.label} already sent; nothing added`
          : `build-digest: week=${week.label} send started at ${built.sendStartedAt} not confirmed; nothing added (run send to check)`,
      );
      return 0;
    }
    const { eligible, entries, counts, sources, unreadableIds } = built;

    // Entries that turned unreadable after being claimed count as skipped too.
    const skipped = eligible.invalid.length + counts.unreadable;
    for (const item of eligible.invalid) deps.err(`item=${item.id} skipped reason=${scrubUserinfo(item.reason)}`);
    // A claimed row that stopped validating is listed in the file but never counted as a verdict; say which.
    for (const item of unreadableIds) deps.err(`item=${item.id} skipped reason=${scrubUserinfo(item.reason)} claimed=yes`);
    const held = heldTotal(eligible.held);
    deps.out(
      `build-digest: week=${week.label} file=${relPath} added=${eligible.ready.length} listed=${entries.length} ` +
        `watch=${counts.watch} skim=${counts.skim} skip=${counts.skip} no_transcript=${counts.noTranscript} held=${held} skipped=${skipped} posts=${counts.posts} ` +
        `post_watch=${counts.postWatch} post_skim=${counts.postSkim} post_skip=${counts.postSkip} unreadable=${counts.unreadable} auto_pick=${counts.autoPick} sources_failing=${sources.length}`,
    );
    deps.out(
      `held: ${Object.entries(eligible.held)
        .map(([k, v]) => `${k}=${v}`)
        .join(" ")} oldest=${eligible.oldestHeld === null ? "-" : eligible.oldestHeld.slice(0, 10)}`,
    );
    return skipped > 0 ? 1 : 0;
  } catch (err) {
    deps.err(describeError(err));
    return 2;
  } finally {
    db.close();
  }
}
