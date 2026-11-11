import { join } from "node:path";
import { createDigestStore } from "./db/digests";
import { openDatabase, type Db } from "./db/open";
import { isoWeek, previousIsoWeek } from "./digest/week";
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
 * Reads whether the current ISO week (Europe/Warsaw), or with `--previous` the one before it, was sent. Needs no mail variable.
 * Exit 0 sent; 1 not built, built but not sent, or uncertain (a send started and was never confirmed); 2 usage or database.
 */
export async function runCheckSent(deps: RunCheckSentDeps, args: string[]): Promise<number> {
  if (args.length > 1 || (args.length === 1 && args[0] !== "--previous")) {
    deps.err("usage: check-sent [--previous]");
    return 2;
  }
  const week = (args.length === 1 ? previousIsoWeek(deps.now()) : isoWeek(deps.now())).label;
  let db: Db;
  try {
    db = deps.openDatabase(join(deps.root, "data", "ai-digest.db"));
  } catch (err) {
    deps.err(describeError(err));
    return 2;
  }
  try {
    const row = createDigestStore(db).digest(week);
    if (!row) {
      deps.out(`check: week=${week} not built`);
      return 1;
    }
    if (row.sentAt != null) {
      deps.out(`check: week=${week} sent at ${row.sentAt}`);
      return 0;
    }
    if (row.sendStartedAt != null) {
      deps.out(`check: week=${week} uncertain (send started ${row.sendStartedAt})`);
      return 1;
    }
    deps.out(`check: week=${week} built, not sent`);
    return 1;
  } finally {
    db.close();
  }
}
