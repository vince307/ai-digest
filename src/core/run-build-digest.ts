import { join } from "node:path";
import { writeFileAtomic } from "./fs-atomic";
import { openDatabase, type Db } from "./db/open";
import { createDigestStore, heldTotal } from "./db/digests";
import { createSourceHealthStore } from "./db/source-health";
import { createEditionStore, closeEditionsDbs, openEditionsWriter, type EditionRow } from "./db/editions";
import { isoWeek } from "./digest/week";
import { type Slot, editionFor, editionSendState, hasTuesday, legacyState, membership, missingEditionState, orphanedEditions } from "./digest/edition";
import { renderDigest } from "./digest/render";
import { scrubUserinfo } from "./transcripts/types";
import { digestFiles } from "./digest/files";
import { engineDbPath } from "./paths";
import { describeError } from "./fatal";
import { channelLabels } from "./summarise/input";

export interface RunBuildDigestDeps {
  root: string;
  openDatabase: (path: string) => Db;
  now: () => Date;
  channels: () => Map<string, string>;
  /** Opens (creating) `editions.db` of the root; a test seam for the cross-file fault rows. */
  openEditions?: (root: string) => Db;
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

const USAGE = "usage: build-digest [--tuesday]";

type Closed = { closed: true; line: string; orphaned: number };

/**
 * Builds the caller's edition: the Friday edition with no argument, on any weekday, the Tuesday edition with `--tuesday`
 * (the slot is never derived from the weekday). The week row and the cumulative week file stay as the previous image
 * reads them. Exit codes: 0 file written and nothing skipped (or a closed edition), 1 file written but an item was skipped, or a sent week whose Tuesday edition rows are gone (`by=week orphaned=<n>`), 2 nothing written.
 */
export function runBuildDigest(deps: RunBuildDigestDeps, args: string[]): number {
  if (args.length > 1 || (args.length === 1 && args[0] !== "--tuesday")) {
    deps.err(USAGE);
    return 2;
  }
  const slot: Slot = args.length === 1 ? 2 : 5;
  let db: Db;
  try {
    db = deps.openDatabase(engineDbPath(deps.root));
  } catch (err) {
    deps.err(describeError(err));
    return 2;
  }
  try {
    const store = createDigestStore(db);
    const editions = createEditionStore((deps.openEditions ?? openEditionsWriter)(deps.root));
    const now = deps.now();
    const week = isoWeek(now);
    const ed = editionFor(now, slot);
    const relPath = `digest/${week.label}.md`;
    const edPath = `digest/${ed.label}.md`;
    const labels = deps.channels();
    const tag = `week=${week.label} edition=${ed.label}`;

    const build = db.transaction(() => {
      // A sent or sending edition is closed (by its own markers, or by the week row another image wrote).
      const weekRow = store.digest(week.label);
      const weekEds = editions.editionsOfWeek(week.label);
      const own = weekEds.find((e) => e.label === ed.label);
      const state = own
        ? editionSendState(own, weekRow, weekEds)
        : weekEds.length > 0
          ? missingEditionState(slot, weekRow, weekEds)
          : legacyState(weekRow);
      if (state === "sent" || state === "uncertain") {
        const startedAt = own?.sendStartedAt ?? weekRow?.sendStartedAt ?? "-";
        // A lost editions.db after a Tuesday edition: the week row alone says sent, the Tuesday file says otherwise.
        const orphaned = state === "sent" ? orphanedEditions(week.label, weekEds, digestFiles(deps.root), weekRow?.sentAt ?? null) : 0;
        return {
          closed: true as const,
          orphaned,
          line:
            state === "sent"
              ? `build-digest: ${tag} already sent; nothing added${orphaned > 0 ? ` by=week orphaned=${orphaned}` : ""}`
              : `build-digest: ${tag} send started at ${startedAt} not confirmed; nothing added (run send to check)`,
        } satisfies Closed;
      }
      const eligible = store.eligible(now);
      store.saveDigest(week.label, relPath, now);
      store.claim(week.label, eligible.ready, now);

      // The edition's members: the week's claims by the membership rule, with this build's claims attributed to it.
      const row: EditionRow = own ?? {
        label: ed.label, week: week.label, slot, path: edPath, createdAt: now.toISOString(), builtAt: now.toISOString(), sendStartedAt: null, sentAt: null,
      };
      const allEds = own ? weekEds : [...weekEds, row];
      const weekEntries = store.entries(week.label);
      const attributions = editions.attributions(week.label);
      for (const it of eligible.ready) attributions[it.id] ??= ed.label;
      const mine = new Set(membership(weekEntries.map((e) => e.id), attributions, allEds)[ed.label] ?? []);
      const entries = weekEntries.filter((e) => mine.has(e.id));
      // The later of the two: a week the previous image rebuilt after its edition row was written is the newer date.
      const prevEdition = editions.previousBuiltAt(ed.label);
      const prevWeek = store.previousBuiltAt(week.label);
      const since = prevEdition !== null && prevWeek !== null ? (prevEdition > prevWeek ? prevEdition : prevWeek) : (prevEdition ?? prevWeek);
      const sources = createSourceHealthStore(db).failing(since);
      const model = hasTuesday(allEds) ? { slot, since: since === null ? null : new Date(since) } : undefined;
      const rendered = renderDigest({ week: week.week, buildDate: now, entries, labels, sources, ...(model ? { edition: model } : {}) });
      deps.writeFile(join(deps.root, edPath), rendered.text);
      const weekText = renderDigest({ week: week.week, buildDate: now, entries: weekEntries, labels, sources }).text;
      deps.writeFile(join(deps.root, relPath), weekText);
      // The cross-file write comes last: a fault here rolls the claims back, so no item sits in editions.db alone.
      // One editions.db transaction: an edition row without its attributions would send its items twice.
      editions.recordBuild(ed.label, edPath, eligible.ready.map((r) => r.id), now);
      return { eligible, entries, counts: rendered.counts, sources, unreadableIds: rendered.unreadableIds };
    });
    const built = build.immediate();
    if (built.closed) {
      deps.out(built.line);
      return built.orphaned > 0 ? 1 : 0;
    }
    const { eligible, entries, counts, sources, unreadableIds } = built;

    // Entries that turned unreadable after being claimed count as skipped too.
    const skipped = eligible.invalid.length + counts.unreadable;
    for (const item of eligible.invalid) deps.err(`item=${item.id} skipped reason=${scrubUserinfo(item.reason)}`);
    // A claimed row that stopped validating is listed in the file but never counted as a verdict; say which.
    for (const item of unreadableIds) deps.err(`item=${item.id} skipped reason=${scrubUserinfo(item.reason)} claimed=yes`);
    const held = heldTotal(eligible.held);
    deps.out(
      `build-digest: ${tag} file=${relPath} added=${eligible.ready.length} listed=${entries.length} ` +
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
    closeEditionsDbs();
  }
}
