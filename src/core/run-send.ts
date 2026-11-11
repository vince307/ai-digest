import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openDatabase, type Db } from "./db/open";
import { createDigestStore } from "./db/digests";
import { isoWeek } from "./digest/week";
import { describeError } from "./fatal";
import { composeDigestMail } from "./mail/compose";
import {
  createTransport,
  isCertainlyUndelivered,
  readMailConfig,
  redactor,
  type MailConfig,
  type MailTransport,
} from "./mail/smtp";
import { scrubUserinfo } from "./transcripts/types";

export interface RunSendDeps {
  root: string;
  env: Record<string, string | undefined>;
  openDatabase: (path: string) => Db;
  now: () => Date;
  /** Synchronous: it is called inside the immediate transaction. */
  readFile: (path: string) => string;
  transport: (config: MailConfig) => MailTransport;
  out: (line: string) => void;
  err: (line: string) => void;
}

export function defaultRunSendDeps(root: string): RunSendDeps {
  return {
    root,
    env: process.env,
    openDatabase,
    now: () => new Date(),
    readFile: (path) => readFileSync(path, "utf8"),
    transport: (config) => createTransport(config),
    out: (line) => console.log(line),
    err: (line) => console.error(line),
  };
}

const USAGE = "usage: send [<YYYY-Www>]";
const WEEK = /^\d{4}-W\d{2}$/;

/**
 * Exit codes: 0 sent or already sent; 1 send failed, uncertain week, or the current week is not built;
 * 2 usage, configuration, database, explicit week without a row, or an unreadable digest file.
 */
export async function runSend(deps: RunSendDeps, args: string[]): Promise<number> {
  if (args.length > 1 || (args[0] !== undefined && !WEEK.test(args[0]))) {
    deps.err(USAGE);
    return 2;
  }
  const explicit = args[0];
  const mode = explicit === undefined ? "auto" : "explicit";

  const cfg = readMailConfig(deps.env);
  if (!cfg.ok) {
    deps.err(`send: mail configuration missing or invalid: ${cfg.problems.join(", ")}`);
    return 2;
  }
  const config = cfg.config;
  const redact = redactor(config);
  const now = deps.now();
  const week = explicit ?? isoWeek(now).label;

  let db: Db;
  try {
    db = deps.openDatabase(join(deps.root, "data", "ai-digest.db"));
  } catch (err) {
    deps.err(scrubUserinfo(err instanceof Error ? err.message : String(err)));
    return 2;
  }
  try {
    const store = createDigestStore(db);
    if (mode === "auto") for (const older of store.unsentOlder(week)) deps.out(`send: unsent older week=${older}`);

    const existing = store.digest(week);
    if (!existing) {
      if (mode === "explicit") {
        deps.err(`send: week=${week} has no digest row; run build-digest first`);
        return 2;
      }
      deps.err(`send: week=${week} not built; run build-digest first`);
      return 1;
    }
    if (mode === "auto") {
      const refusal = refuse(week, existing);
      if (refusal) {
        deps.out(refusal.line);
        return refusal.code;
      }
    }

    const compose = () => composeDigestMail({ week, markdown: deps.readFile(join(deps.root, existing.path)) });
    // Fail fast: a local problem writes nothing and touches no network.
    try {
      compose();
    } catch (err) {
      deps.err(`send: week=${week} cannot compose the mail: ${describeError(err, redact)}`);
      return 2;
    }

    const transport = deps.transport(config);
    try {
      await transport.verify();
    } catch (err) {
      deps.err(failureLine(week, err, "none", redact));
      return 1;
    }

    // Re-read the row and the file under the write lock, so a concurrent build cannot add an item between this
    // composition and the marker that stops the week from growing.
    let begun: { state: string; previous: string | null; mail: ReturnType<typeof compose> | null };
    try {
      begun = db
        .transaction(() => {
          const mail = compose();
          const r = store.beginSend(week, now, mode);
          return { ...r, mail: r.state === "fresh" ? mail : null };
        })
        .immediate();
    } catch (err) {
      deps.err(`send: week=${week} cannot start the send: ${describeError(err, redact)}`);
      return 2;
    }
    if (begun.mail === null) {
      const again = store.digest(week);
      const refusal = again ? refuse(week, again) : undefined;
      if (refusal) {
        deps.out(refusal.line);
        return refusal.code;
      }
      deps.err(`send: week=${week} not built; run build-digest first`);
      return 1;
    }

    try {
      await transport.sendMail({ from: config.from, to: config.to, ...begun.mail });
    } catch (err) {
      let cleared = false;
      if (isCertainlyUndelivered(err)) {
        try {
          store.restoreSendStarted(week, begun.previous);
          cleared = true;
        } catch {
          cleared = false;
        }
      }
      deps.err(failureLine(week, err, cleared ? "cleared" : "kept", redact));
      return 1;
    }
    try {
      store.markSent(week, deps.now());
    } catch (err) {
      deps.err(failureLine(week, err, "kept", redact));
      return 1;
    }
    deps.out(`send: week=${week} sent`);
    return 0;
  } catch (err) {
    deps.err(`send: ${describeError(err, redact)}`);
    return 2;
  } finally {
    db.close();
  }
}

function refuse(
  week: string,
  row: { sentAt: string | null; sendStartedAt: string | null },
): { line: string; code: number } | undefined {
  if (row.sentAt != null) return { line: `send: week=${week} already sent at ${row.sentAt}; nothing sent`, code: 0 };
  if (row.sendStartedAt != null) {
    return {
      line: `send: week=${week} uncertain: a send started at ${row.sendStartedAt} was not confirmed; check the inbox, then run send ${week}`,
      code: 1,
    };
  }
  return undefined;
}

function failureLine(week: string, err: unknown, marker: "cleared" | "kept" | "none", redact: (s: string) => string): string {
  const o = typeof err === "object" && err !== null ? (err as { command?: unknown; code?: unknown }) : {};
  const stage = typeof o.command === "string" ? o.command : "-";
  const code = typeof o.code === "string" ? o.code : "-";
  const text = err instanceof Error ? describeError(err, redact) : redact(String(err));
  return `send: week=${week} failed stage=${stage} code=${code} marker=${marker} | ${text}`;
}
