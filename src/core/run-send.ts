import { existsSync, readFileSync } from "node:fs";
import { describeDbError } from "./portal/log";
import { join } from "node:path";
import { openDatabase, type Db } from "./db/open";
import { createDigestStore, createWeekMirror } from "./db/digests";
import { closeEditionsDbs, createEditionStore, editionsDbPath, openEditionsWriter, type EditionStore } from "./db/editions";
import { EDITION_LABEL, editionSendState, hasTuesday, legacyState, missingEditionState, orphanedEditions, parseEdition, type Slot } from "./digest/edition";
import { isoWeek } from "./digest/week";
import { digestFiles } from "./digest/files";
import { engineDbPath } from "./paths";
import { describeError } from "./fatal";
import { runActiveMarker } from "./status/run-active";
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
  /** Opens `editions.db` of the root (only called when the file exists); a test seam for the cross-file fault rows. */
  openEditions?: (root: string) => Db;
  /** The live wrapper marker of the root (`send --confirm` refuses while a scheduled run is in flight); a test seam. */
  runActive?: (root: string, now: Date) => { mode: string } | null;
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

const USAGE = "usage: send [--tuesday|<YYYY-Www-d>|<YYYY-Www>] | send --confirm <YYYY-Www-d|YYYY-Www>";
const WEEK = /^\d{4}-W\d{2}$/;

/** What a send acts on: a legacy week row (no `edition`) or one edition. */
interface Target {
  week: string;
  edition?: string;
}

/**
 * Exit codes: 0 every attempted edition or week was sent or already sent; 1 a send failed, one is uncertain, or the
 * current edition is not built; 2 usage, configuration, database, an explicit label without a row, or a digest file that
 * cannot be composed. When several are attempted the worst code wins (2 > 1 > 0).
 */
export async function runSend(deps: RunSendDeps, args: string[]): Promise<number> {
  if (args[0] === "--confirm") return runConfirm(deps, args.slice(1));
  const arg = args[0];
  if (args.length > 1 || (arg !== undefined && arg !== "--tuesday" && !WEEK.test(arg) && !EDITION_LABEL.test(arg))) {
    deps.err(USAGE);
    return 2;
  }
  const explicit = arg === undefined || arg === "--tuesday" ? undefined : arg;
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
  const slot: Slot = arg === "--tuesday" ? 2 : 5;
  const parsed = explicit !== undefined ? parseEdition(explicit) : null;
  const week = parsed?.week ?? explicit ?? isoWeek(now).label;
  const currentEdition = parsed?.slot !== undefined ? explicit! : `${week}-${slot}`;
  let current: Target = parsed ? { week, edition: currentEdition } : { week };
  const tagOf = (t: Target) => `week=${t.week}${t.edition ? ` edition=${t.edition}` : ""}`;

  let db: Db;
  try {
    db = deps.openDatabase(engineDbPath(deps.root));
  } catch (err) {
    deps.err(describeError(err));
    return 2;
  }
  try {
    const store = createDigestStore(db);
    // `editions.db` exists only once an edition was built; a root without it is the previous image's, all legacy weeks.
    const editions: EditionStore | undefined = existsSync(editionsDbPath(deps.root))
      ? createEditionStore((deps.openEditions ?? openEditionsWriter)(deps.root))
      : undefined;
    const weekHasEditions = (w: string) => editions !== undefined && editions.editionsOfWeek(w).length > 0;

    if (mode === "explicit" && parsed === null && weekHasEditions(week)) {
      const labels = editions!.editionsOfWeek(week).map((e) => e.label).join(", ");
      deps.err(`send: week=${week} has editions; name one: ${labels}`);
      return 2;
    }
    if (mode === "auto") {
      // The current Friday edition; a week with no edition rows stays the previous image's one implicit edition.
      current = slot === 5 && !weekHasEditions(week) ? { week } : { week, edition: currentEdition };
    }

    // One transport, verified once, lazily: a run that sends nothing opens no connection.
    let transport: MailTransport | undefined;
    let verified = false;
    const ensureVerified = async (t: Target): Promise<boolean> => {
      transport ??= deps.transport(config);
      if (verified) return true;
      try {
        await transport.verify();
      } catch (err) {
        deps.err(failureLine(tagOf(t), err, "none", redact));
        return false;
      }
      verified = true;
      return true;
    };
    const sendTarget = (t: Target, m: "auto" | "explicit", older = false) =>
      sendOne({ deps, db, store, editions, config, list, redact, now, ensureVerified, transport: () => transport!, listMissed: storeFault, tagOf }, t, m, older);

    let worst = 0;
    if (mode === "auto") {
      // Oldest first; an uncertain one alarms and is never sent, a certain one is sent before the current edition.
      const older: { label: string; target: Target }[] = [
        ...store
          .unsentOlder(week)
          .filter((o) => !weekHasEditions(o.week))
          .map((o) => ({ label: o.week, target: { week: o.week } })),
        ...(editions?.unsentBefore(currentEdition) ?? [])
          // An edition another image sent by the week row is not listed again.
          .filter((l) => !sentByTheWeekRow(store, editions!, l))
          .map((l) => ({ label: l, target: { week: l.slice(0, 8), edition: l } })),
      ].sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0));
      for (const o of older) {
        const r = await sendTarget(o.target, "auto", true);
        worst = Math.max(worst, r.code);
        if (r.stop) {
          deps.err(`send: ${tagOf(current)} not tried: an older week's send failed`);
          return Math.max(worst, floor);
        }
      }
    }
    const r = await sendTarget(current, mode);
    return Math.max(worst, r.code, floor);
  } catch (err) {
    deps.err(`send: ${tagOf(current)} error: ${describeError(err, redact)}`);
    return 2;
  } finally {
    db.close();
    closeEditionsDbs();
  }
}

/**
 * `send --confirm <label>`: the owner checked the inbox and the uncertain send did arrive, so `sent_at` becomes the
 * confirm time without mailing again. Reads no SMTP configuration. Exit 0 confirmed, 1 not uncertain, 2 usage or a fault.
 */
async function runConfirm(deps: RunSendDeps, rest: string[]): Promise<number> {
  const label = rest[0];
  if (rest.length !== 1 || label === undefined || !(WEEK.test(label) || EDITION_LABEL.test(label))) {
    deps.err(USAGE);
    return 2;
  }
  const parsed = parseEdition(label);
  const week = parsed?.week ?? label;
  const tag = `week=${week}${parsed ? ` edition=${label}` : ""}`;
  // The confirm time: read once, before the transaction. `sent_at` is the moment the engine learned the mail was delivered.
  const at = deps.now();
  const live = (deps.runActive ?? ((root, now) => runActiveMarker({ AI_DIGEST_ROOT: root }, now, { logError: deps.err })))(deps.root, at);
  if (live !== null) {
    deps.out(`send: ${tag} not confirmed: run active (mode=${live.mode}); try again after it ends`);
    return 1;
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
    const editions: EditionStore | undefined = existsSync(editionsDbPath(deps.root))
      ? createEditionStore((deps.openEditions ?? openEditionsWriter)(deps.root))
      : undefined;
    if (!parsed && editions !== undefined && editions.editionsOfWeek(week).length > 0) {
      const labels = editions.editionsOfWeek(week).map((e) => e.label).join(", ");
      deps.err(`send: week=${week} has editions; name one: ${labels}`);
      return 2;
    }
    const mirror = createWeekMirror(db);
    // The state is re-read under the `ai-digest.db` write lock. `editions.db` is another file, outside this transaction, so
    // its write comes last inside it: a failed edition write rolls the week mirror back, and a failed mirror never leaves a
    // sent edition behind whose week row the previous image would still read as unsent (a rerun could not repair it).
    const result = db
      .transaction((): { state: string } | { at: string } => {
        const weekRow = store.digest(week);
        if (!parsed) {
          const state = legacyState(weekRow);
          if (state !== "uncertain" || weekRow?.sendStartedAt == null) return { state };
          store.markSent(week, at);
          return { at: at.toISOString() };
        }
        const weekEds = editions?.editionsOfWeek(week) ?? [];
        const ed = weekEds.find((e) => e.label === label);
        if (!ed || !editions) return { state: "missing" };
        const state = editionSendState(ed, weekRow, weekEds);
        if (state !== "uncertain" || (ed.sendStartedAt ?? weekRow?.sendStartedAt ?? null) === null) return { state };
        mirror.sent(week, at, ed.sentAt);
        editions.markSent(label, at);
        return { at: at.toISOString() };
      })
      .immediate();
    if ("at" in result) {
      deps.out(`send: ${tag} confirmed sent_at=${result.at} (no mail)`);
      deps.out(`send: ${tag} list: systemctl start ai-digest-newsletter.service (within 36 h)`);
      return 0;
    }
    deps.out(`send: ${tag} not uncertain (state=${result.state}); nothing confirmed`);
    return 1;
  } catch (err) {
    deps.err(`send: ${tag} confirm failed | ${describeDbError(err)}`);
    return 2;
  } finally {
    db.close();
    closeEditionsDbs();
  }
}

interface SendCtx {
  deps: RunSendDeps;
  db: Db;
  store: ReturnType<typeof createDigestStore>;
  editions: EditionStore | undefined;
  config: MailConfig;
  list: string[];
  redact: (s: string) => string;
  now: Date;
  ensureVerified: (t: Target) => Promise<boolean>;
  transport: () => MailTransport;
  /** The stored list could not be read, so this week may have missed it (OB-214). */
  listMissed: boolean;
  tagOf: (t: Target) => string;
}

type RowState = "fresh" | "sent" | "uncertain";
type View =
  | { kind: "missing" }
  | { kind: "row"; path: string; state: RowState; sentAt: string | null; sendStartedAt: string | null; slot?: Slot }
  /** An edition never built, but another image sent the week after the last build. */
  | { kind: "by_week"; sentAt: string };

interface Begun {
  state: string;
  previous: string | null;
  mail: ReturnType<typeof composeDigestMail> | null;
  /** Writes both markers back after a certain failure. */
  restore: () => void;
  /** Records a confirmed delivery in the edition and the week row. */
  markSent: (at: Date) => void;
}

/** Whether the week row says this unsent edition was sent (by another image after it was built). */
function sentByTheWeekRow(store: ReturnType<typeof createDigestStore>, editions: EditionStore, label: string): boolean {
  const parsed = parseEdition(label);
  if (!parsed) return false;
  const weekEds = editions.editionsOfWeek(parsed.week);
  const ed = weekEds.find((e) => e.label === label);
  return ed !== undefined && editionSendState(ed, store.digest(parsed.week), weekEds) === "sent";
}

/** `stop` means a send failed or may have gone out: later ones must not follow it. */
async function sendOne(ctx: SendCtx, target: Target, mode: "auto" | "explicit", older = false): Promise<{ code: number; stop: boolean }> {
  const { deps, db, store, editions, config, list, redact, now } = ctx;
  const { week } = target;
  const tag = ctx.tagOf(target);
  const name = target.edition ?? week;
  const mirror = createWeekMirror(db);

  const view = (): View => {
    if (target.edition === undefined) {
      const row = store.digest(week);
      if (!row) return { kind: "missing" };
      const state: RowState = row.sentAt != null ? "sent" : row.sendStartedAt != null ? "uncertain" : "fresh";
      return { kind: "row", path: row.path, state, sentAt: row.sentAt, sendStartedAt: row.sendStartedAt };
    }
    const weekRow = store.digest(week);
    const weekEds = editions?.editionsOfWeek(week) ?? [];
    const ed = weekEds.find((e) => e.label === target.edition);
    if (!ed) {
      const p = parseEdition(target.edition)!;
      return weekEds.length > 0 && weekRow?.sentAt != null && missingEditionState(p.slot, weekRow, weekEds) === "sent"
        ? { kind: "by_week", sentAt: weekRow.sentAt }
        : { kind: "missing" };
    }
    return {
      kind: "row",
      path: ed.path,
      state: editionSendState(ed, weekRow, weekEds),
      sentAt: ed.sentAt ?? weekRow?.sentAt ?? null,
      sendStartedAt: ed.sendStartedAt ?? weekRow?.sendStartedAt ?? null,
      ...(hasTuesday(weekEds) ? { slot: ed.slot } : {}),
    };
  };
  const refuse = (v: View): { line: string; code: number } | undefined => {
    if (v.kind === "by_week") return { line: `send: ${tag} already sent at ${v.sentAt}; nothing sent`, code: 0 };
    if (v.kind !== "row") return undefined;
    if (v.state === "sent") {
      // A week-keyed target with a surviving Tuesday file and no edition rows: editions.db was lost after a Tuesday send.
      const orphaned = target.edition === undefined ? orphanedEditions(week, editions?.editionsOfWeek(week) ?? [], digestFiles(deps.root), v.sentAt) : 0;
      return orphaned > 0
        ? { line: `send: ${tag} already sent at ${v.sentAt}; nothing sent by=week orphaned=${orphaned}`, code: 1 }
        : { line: `send: ${tag} already sent at ${v.sentAt}; nothing sent`, code: 0 };
    }
    if (v.state === "uncertain") {
      return { line: `send: ${tag} uncertain: a send started at ${v.sendStartedAt} was not confirmed; check the inbox, then run send --confirm ${name} (delivered) or send ${name} (not delivered)`, code: 1 };
    }
    return undefined;
  };

  const existing = view();
  if (existing.kind === "missing") {
    if (mode === "explicit") {
      deps.err(target.edition === undefined ? `send: week=${week} has no digest row; run build-digest first` : `send: ${tag} has no edition row; run build-digest first`);
      return { code: 2, stop: false };
    }
    deps.err(`send: ${tag} not built; run build-digest first`);
    return { code: 1, stop: false };
  }
  if (mode === "auto") {
    const refusal = refuse(existing);
    if (refusal) {
      deps.out(refusal.line);
      return { code: refusal.code, stop: false };
    }
  }
  if (existing.kind !== "row") return { code: 2, stop: false }; // by_week in explicit mode cannot occur: the edition has no row

  const compose = () => {
    const v = view();
    if (v.kind !== "row") throw new Error("digest row vanished");
    return composeDigestMail({ week, ...(v.slot !== undefined ? { slot: v.slot } : {}), markdown: deps.readFile(join(deps.root, existing.path)) });
  };
  // Fail fast: a local problem writes nothing and touches no network.
  try {
    compose();
  } catch (err) {
    // An older week's lost file is not a configuration error: skip it (exit 1) and still try the current week.
    if (older) {
      deps.err(`send: ${tag} skipped: cannot compose the mail: ${describeError(err, redact)}`);
      return { code: 1, stop: false };
    }
    deps.err(`send: ${tag} cannot compose the mail: ${describeError(err, redact)}`);
    return { code: 2, stop: false };
  }

  if (!(await ctx.ensureVerified(target))) return { code: 1, stop: true };
  const transport = ctx.transport();

  // Re-read the row and the file under the write lock, so a concurrent build cannot add an item between this
  // composition and the marker that stops the week from growing. The `editions.db` write is the last statement.
  let begun: Begun;
  try {
    begun = db
      .transaction((): Begun => {
        const mail = compose();
        if (target.edition === undefined) {
          const r = store.beginSend(week, now, mode);
          return {
            ...r,
            mail: r.state === "fresh" ? mail : null,
            restore: () => store.restoreSendStarted(week, r.previous),
            markSent: (at) => store.markSent(week, at),
          };
        }
        const ed = editions!.edition(target.edition);
        if (!ed) return { state: "missing", previous: null, mail: null, restore: () => {}, markSent: () => {} };
        if (mode === "auto") {
          const st = editionSendState(ed, store.digest(week), editions!.editionsOfWeek(week));
          if (st !== "fresh") return { state: st, previous: ed.sendStartedAt, mail: null, restore: () => {}, markSent: () => {} };
        }
        const started = mirror.start(week, now, ed.sendStartedAt);
        const r = editions!.beginSend(target.edition, now, mode);
        return {
          ...r,
          mail,
          restore: () => {
            editions!.restoreSendStarted(target.edition!, r.previous);
            if (started) mirror.restoreStart(week, started.restore);
          },
          markSent: (at) => {
            editions!.markSent(target.edition!, at);
            mirror.sent(week, at, ed.sentAt);
          },
        };
      })
      .immediate();
  } catch (err) {
    deps.err(`send: ${tag} cannot start the send: ${describeError(err, redact)}`);
    return { code: 2, stop: false };
  }
  if (begun.mail === null) {
    const refusal = refuse(view());
    if (refusal) {
      deps.out(refusal.line);
      return { code: refusal.code, stop: false };
    }
    deps.err(`send: ${tag} not built; run build-digest first`);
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
        begun.restore();
        cleared = true;
      } catch (restoreErr) {
        restoreError = restoreErr;
      }
    }
    deps.err(failureLine(tag, err, cleared ? "cleared" : "kept", redact));
    if (restoreError !== undefined) {
      deps.err(`send: ${tag} marker restore failed | ${describeError(restoreError, redact)}`);
    }
    return { code: 1, stop: true };
  }
  try {
    begun.markSent(deps.now());
  } catch (err) {
    deps.err(`send: ${tag} sent but not recorded marker=kept | ${describeError(err, redact)}`);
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
  // The edition token follows `sent`, so the wrappers' `^send: week=… sent( .*)? rejected=` patterns keep matching.
  deps.out(
    `send: week=${week} sent${target.edition ? ` edition=${target.edition}` : ""}${id ? ` message_id=${id}` : ""}${reply ? ` response="${reply}"` : ""}${ctx.listMissed ? " list_missed=yes" : ""}${rejected > 0 && idx.length > 0 ? ` rejected_idx=${idx.join(",")}` : ""}${rejected > 0 ? ` rejected=${rejected}` : ""}`,
  );
  return { code: rejected > 0 ? 1 : 0, stop: false };
}

function failureLine(tag: string, err: unknown, marker: "cleared" | "kept" | "none", redact: (s: string) => string): string {
  const o = typeof err === "object" && err !== null ? (err as { command?: unknown; code?: unknown }) : {};
  const stage = typeof o.command === "string" ? o.command : "-";
  const code = typeof o.code === "string" ? o.code : "-";
  const text = err instanceof Error ? describeError(err, redact) : redact(String(err));
  return `send: ${tag} failed stage=${stage} code=${code} marker=${marker} | ${text}`;
}
