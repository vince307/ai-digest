import { createDigestStore, sendState } from "./db/digests";
import { openDatabase, type Db } from "./db/open";
import { isoWeek, previousIsoWeek } from "./digest/week";
import { digestFiles } from "./digest/files";
import { engineDbPath } from "./paths";
import { createEditionStore, withEditionsRead } from "./db/editions";
import { editionSendState, missingEditionState, orphanedEditions, type Slot } from "./digest/edition";
import { describeError } from "./fatal";

export interface RunCheckSentDeps {
  root: string;
  openDatabase: (path: string) => Db;
  now: () => Date;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunCheckSentDeps(root: string): RunCheckSentDeps {
  return {
    root,
    openDatabase,
    now: () => new Date(),
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

/**
 * Reads whether the current week's Friday edition, with `--previous` the previous week's Friday edition, with `--tuesday`
 * the current week's Tuesday edition, was sent. A week with no edition rows is the previous image's one implicit edition
 * and prints today's line. Needs no mail variable.
 * Exit 0 sent; 1 not built, built but not sent, uncertain, or sent with a lost Tuesday edition (`by=week orphaned=<n>`) (a send started and was never confirmed); 2 usage or database.
 */
export async function runCheckSent(deps: RunCheckSentDeps, args: string[]): Promise<number> {
  if (args.length > 1 || (args.length === 1 && args[0] !== "--previous" && args[0] !== "--tuesday")) {
    deps.err("usage: check-sent [--previous|--tuesday]");
    return 2;
  }
  const slot: Slot = args[0] === "--tuesday" ? 2 : 5;
  const week = (args[0] === "--previous" ? previousIsoWeek(deps.now()) : isoWeek(deps.now())).label;
  const label = `${week}-${slot}`;
  let db: Db;
  try {
    db = deps.openDatabase(engineDbPath(deps.root));
  } catch (err) {
    deps.err(describeError(err));
    return 2;
  }
  try {
    const store = createDigestStore(db);
    const weekRow = store.digest(week);
    const read = withEditionsRead({ AI_DIGEST_ROOT: deps.root }, (edb) => createEditionStore(edb).editionsOfWeek(week));
    if (!read.ok && read.state !== "none") {
      deps.err(`check: week=${week} edition=${label} editions store ${read.state}`);
      return 2;
    }
    const weekEds = read.ok ? read.value : [];
    const tag = `week=${week} edition=${label}`;
    if (weekEds.length === 0 && slot === 5) {
      // The previous image's one implicit edition: today's line.
      const state = sendState(weekRow);
      switch (state.kind) {
        case "not_built":
          deps.out(`check: week=${week} not built`);
          return 1;
        case "sent": {
          // A lost editions.db after a Tuesday edition: the week row says sent, the Tuesday file says there were two.
          const orphaned = orphanedEditions(week, weekEds, digestFiles(deps.root), state.at);
          deps.out(`check: week=${week} sent at ${state.at}${orphaned > 0 ? ` by=week orphaned=${orphaned}` : ""}`);
          return orphaned > 0 ? 1 : 0;
        }
        case "uncertain":
          deps.out(`check: week=${week} uncertain (send started ${state.startedAt})`);
          return 1;
        case "unsent":
          deps.out(`check: week=${week} built, not sent`);
          return 1;
      }
    }
    const ed = weekEds.find((e) => e.label === label);
    if (!ed) {
      if (missingEditionState(slot, weekRow, weekEds) === "sent") {
        deps.out(`check: ${tag} sent at ${weekRow!.sentAt}`);
        return 0;
      }
      deps.out(`check: ${tag} not built`);
      return 1;
    }
    switch (editionSendState(ed, weekRow, weekEds)) {
      case "sent":
        deps.out(`check: ${tag} sent at ${ed.sentAt ?? weekRow?.sentAt}`);
        return 0;
      case "uncertain":
        deps.out(`check: ${tag} uncertain (send started ${ed.sendStartedAt ?? weekRow?.sendStartedAt})`);
        return 1;
      case "fresh":
        deps.out(`check: ${tag} built, not sent`);
        return 1;
    }
  } finally {
    db.close();
  }
}
