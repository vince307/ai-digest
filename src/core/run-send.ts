import { readFileSync } from "node:fs";
import { describeDbError } from "./portal/log";
import { join } from "node:path";
import { openDatabase, type Db } from "./db/open";
import { createDigestStore } from "./db/digests";
import { isoWeek } from "./digest/week";
import { engineDbPath } from "./paths";
import { describeError } from "./fatal";
import { composeDigestMail } from "./mail/compose";
import { effectiveRecipients, type EffectiveRecipients } from "./settings/recipients";
import {
  createTransport,
  isCertainlyUndelivered,
  readMailConfig,
  redactor,
  type MailConfig,
  type MailTransport,
} from "./mail/smtp";

export interface RunSendDeps {
  root: string;
  env: Record<string, string | undefined>;
  openDatabase: (path: string) => Db;
  now: () => Date;
  /** Synchronous: it is called inside the immediate transaction. */
  readFile: (path: string) => string;
  transport: (config: MailConfig) => MailTransport;
  /** The digest's destination; defaults to the stored list with the `MAIL_TO` fallback. */
  recipients?: (env: Record<string, string | undefined>) => EffectiveRecipients;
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
 * Exit codes: 0 every attempted week was sent or already sent; 1 a send failed, a week is uncertain, or the current
 * week is not built; 2 usage, configuration, database, an explicit week without a row, or a digest file that cannot
 * be composed. When several weeks are attempted the worst code wins (2 > 1 > 0).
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
  // The root comes from `deps.root`, never from `deps.env`: the CLI may run with no `AI_DIGEST_ROOT` in its environment.
  const eff = (deps.recipients ?? effectiveRecipients)({ AI_DIGEST_ROOT: deps.root, MAIL_TO: deps.env.MAIL_TO });
  const list = eff.list.length > 0 ? eff.list : [config.to];
  const redact = redactor({ ...config, to: [...new Set([config.to, ...list])] });
  const storeFault = eff.store !== "ok" && eff.store !== "absent";
  const faultTail = storeFault && eff.fault !== undefined ? describeDbError(eff.fault) : "";
  deps.out(`send: recipients=${eff.source === "data" ? "data" : "env"} count=${list.length}${storeFault ? ` store=${eff.store}` : ""}${faultTail ? ` | ${faultTail}` : ""}`);
  // A fallback caused by a store fault never stops a send, but the run must not read as clean.
  const floor = storeFault ? 1 : 0;
  const now = deps.now();
  const week = explicit ?? isoWeek(now).label;

  let db: Db;
  try {
    db = deps.openDatabase(engineDbPath(deps.root));
  } catch (err) {
    deps.err(describeError(err));
    return 2;
  }
  try {
    const store = createDigestStore(db);
    // One transport, verified once, lazily: a run that sends nothing opens no connection.
    let transport: MailTransport | undefined;
    let verified = false;
    const ensureVerified = async (w: string): Promise<boolean> => {
      transport ??= deps.transport(config);
      if (verified) return true;
      try {
        await transport.verify();
      } catch (err) {
        deps.err(failureLine(w, err, "none", redact));
        return false;
      }
      verified = true;
      return true;
    };
    const sendWeek = (w: string, m: "auto" | "explicit", older = false) =>
      sendOneWeek({ deps, db, store, config, list, redact, now, ensureVerified, transport: () => transport!, listMissed: storeFault }, w, m, older);

    let worst = 0;
    if (mode === "auto") {
      // Oldest first; an uncertain week alarms and is never sent, a certain one is sent before the current week.
      for (const older of store.unsentOlder(week)) {
        const r = await sendWeek(older.week, "auto", true);
        worst = Math.max(worst, r.code);
        if (r.stop) {
          deps.err(`send: week=${week} not tried: an older week's send failed`);
          return Math.max(worst, floor);
        }
      }
    }
    const r = await sendWeek(week, mode);
    return Math.max(worst, r.code, floor);
  } catch (err) {
    deps.err(`send: week=${week} error: ${describeError(err, redact)}`);
    return 2;
  } finally {
    db.close();
  }
}

interface WeekCtx {
  deps: RunSendDeps;
  db: Db;
  store: ReturnType<typeof createDigestStore>;
  config: MailConfig;
  list: string[];
  redact: (s: string) => string;
  now: Date;
  ensureVerified: (week: string) => Promise<boolean>;
  transport: () => MailTransport;
  /** The stored list could not be read, so this week may have missed it (OB-214). */
  listMissed: boolean;
}

/** `stop` means a send failed or may have gone out: later weeks must not follow it. */
async function sendOneWeek(
  ctx: WeekCtx,
  week: string,
  mode: "auto" | "explicit",
  older = false,
): Promise<{ code: number; stop: boolean }> {
  const { deps, db, store, config, list, redact, now } = ctx;
  const existing = store.digest(week);
  if (!existing) {
    if (mode === "explicit") {
      deps.err(`send: week=${week} has no digest row; run build-digest first`);
      return { code: 2, stop: false };
    }
    deps.err(`send: week=${week} not built; run build-digest first`);
    return { code: 1, stop: false };
  }
  if (mode === "auto") {
    const refusal = refuse(week, existing);
    if (refusal) {
      deps.out(refusal.line);
      return { code: refusal.code, stop: false };
    }
  }

  const compose = () => composeDigestMail({ week, markdown: deps.readFile(join(deps.root, existing.path)) });
  // Fail fast: a local problem writes nothing and touches no network.
  try {
    compose();
  } catch (err) {
    // An older week's lost file is not a configuration error: skip it (exit 1) and still try the current week.
    if (older) {
      deps.err(`send: week=${week} skipped: cannot compose the mail: ${describeError(err, redact)}`);
      return { code: 1, stop: false };
    }
    deps.err(`send: week=${week} cannot compose the mail: ${describeError(err, redact)}`);
    return { code: 2, stop: false };
  }

  if (!(await ctx.ensureVerified(week))) return { code: 1, stop: true };
  const transport = ctx.transport();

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
    return { code: 2, stop: false };
  }
  if (begun.mail === null) {
    const again = store.digest(week);
    const refusal = again ? refuse(week, again) : undefined;
    if (refusal) {
      deps.out(refusal.line);
      return { code: refusal.code, stop: false };
    }
    deps.err(`send: week=${week} not built; run build-digest first`);
    return { code: 1, stop: false };
  }

  let info: { messageId?: unknown; response?: unknown; rejected?: unknown };
  try {
    info = (await transport.sendMail({ from: config.from, to: list, ...begun.mail })) as typeof info;
  } catch (err) {
    let cleared = false;
    let restoreError: unknown;
    if (isCertainlyUndelivered(err)) {
      try {
        store.restoreSendStarted(week, begun.previous);
        cleared = true;
      } catch (restoreErr) {
        restoreError = restoreErr;
      }
    }
    deps.err(failureLine(week, err, cleared ? "cleared" : "kept", redact));
    if (restoreError !== undefined) {
      deps.err(`send: week=${week} marker restore failed | ${describeError(restoreError, redact)}`);
    }
    return { code: 1, stop: true };
  }
  try {
    store.markSent(week, deps.now());
  } catch (err) {
    deps.err(`send: week=${week} sent but not recorded marker=kept | ${describeError(err, redact)}`);
    return { code: 1, stop: true };
  }
  const id = typeof info?.messageId === "string" ? redact(info.messageId.replace(/[^\x21-\x7e]/g, "")).slice(0, 200) : "";
  const reply = typeof info?.response === "string" ? redact(info.response.replace(/[^\x20-\x7e]/g, " ").replace(/"/g, "'").trim()).slice(0, 200) : "";
  // A partial send (some RCPT refused) is sent: the accepted recipients have it, so the week is never resent.
  const rejectedList = Array.isArray(info?.rejected) ? (info.rejected as unknown[]) : [];
  const rejected = rejectedList.length;
  // 1-based positions in the effective list (never the addresses); an address not in the list is skipped.
  const lower = list.map((a) => a.toLowerCase());
  const idx = [
    ...new Set(
      rejectedList
        .map((r) => (typeof r === "string" ? lower.indexOf(r.toLowerCase()) + 1 : 0))
        .filter((i) => i > 0)
        .sort((a, b) => a - b),
    ),
  ].slice(0, 10);
  deps.out(
    `send: week=${week} sent${id ? ` message_id=${id}` : ""}${reply ? ` response="${reply}"` : ""}${ctx.listMissed ? " list_missed=yes" : ""}${rejected > 0 && idx.length > 0 ? ` rejected_idx=${idx.join(",")}` : ""}${rejected > 0 ? ` rejected=${rejected}` : ""}`,
  );
  return { code: rejected > 0 ? 1 : 0, stop: false };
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
