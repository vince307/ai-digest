import type { EditionRow } from "../db/editions";
import { DIGEST_TZ, isoWeek } from "./week";

export type Slot = 2 | 5;
export const EDITION_LABEL = /^(\d{4}-W\d{2})-([25])$/;
export const SLOT_WORD: Record<Slot, string> = { 2: "wtorek", 5: "piątek" };
export const SLOT_SHORT: Record<Slot, string> = { 2: "wt", 5: "pt" };

interface WeekRowLike {
  sentAt: string | null;
  sendStartedAt: string | null;
}
export type EditionSendState = "fresh" | "sent" | "uncertain";

/**
 * The edition a command builds or sends. The week is the ISO week of the Warsaw date of `now`; the slot comes only
 * from the caller (the `--tuesday` flag), never from the weekday: a manual run on any day builds the Friday edition.
 */
export function editionFor(now: Date, slot: Slot = 5): { week: string; slot: Slot; label: string } {
  const week = isoWeek(now).label;
  return { week, slot, label: `${week}-${slot}` };
}

export function parseEdition(label: string): { week: string; slot: Slot } | null {
  const m = EDITION_LABEL.exec(label);
  return m ? { week: m[1]!, slot: Number(m[2]) as Slot } : null;
}

/** Whether the week has a Tuesday edition: decides the slot word in the subject and header. */
export function hasTuesday(weekEditions: { slot: Slot }[]): boolean {
  return weekEditions.some((e) => e.slot === 2);
}

/**
 * Rule 2: which edition each claimed item belongs to. An attributed claim keeps its edition; an unattributed one goes to
 * the week's open edition (the latest without a send marker), else to the week's latest edition.
 */
export function membership(claims: string[], attributions: Record<string, string>, editions: EditionRow[]): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (editions.length === 0) return out;
  const sorted = [...editions].sort((a, b) => (a.label < b.label ? -1 : 1));
  const open = [...sorted].reverse().find((e) => e.sendStartedAt == null && e.sentAt == null) ?? sorted[sorted.length - 1]!;
  for (const id of claims) {
    const label = attributions[id] ?? open.label;
    (out[label] ??= []).push(id);
  }
  return out;
}

/** Rule 3, narrowed: the week row's `sent_at` counts „by the week” only when another image wrote it after this edition was built. */
function sentByTheWeek(builtAt: string, weekRow: WeekRowLike | undefined, weekEditions: EditionRow[]): boolean {
  const at = weekRow?.sentAt;
  if (at == null || at < builtAt) return false;
  return !weekEditions.some((e) => e.sentAt === at);
}

/** The same rule for the start marker: a send another image started on the week after this edition was built is uncertain. */
function startedByTheWeek(builtAt: string, weekRow: WeekRowLike | undefined, weekEditions: EditionRow[]): boolean {
  const at = weekRow?.sendStartedAt;
  if (at == null || at < builtAt) return false;
  return !weekEditions.some((e) => e.sendStartedAt === at);
}

export function editionSendState(edition: EditionRow, weekRow: WeekRowLike | undefined, weekEditions: EditionRow[]): EditionSendState {
  if (edition.sentAt != null) return "sent";
  if (edition.sendStartedAt != null) return "uncertain";
  if (sentByTheWeek(edition.builtAt, weekRow, weekEditions)) return "sent";
  return startedByTheWeek(edition.builtAt, weekRow, weekEditions) ? "uncertain" : "fresh";
}

/** An edition that was never built: `sent` only when another image sent the week after the week's last edition was built. */
export function missingEditionState(slot: Slot, weekRow: WeekRowLike | undefined, weekEditions: EditionRow[]): "not_built" | "sent" {
  void slot;
  const lastBuilt = weekEditions.reduce((m, e) => (e.builtAt > m ? e.builtAt : m), "");
  return sentByTheWeek(lastBuilt, weekRow, weekEditions) ? "sent" : "not_built";
}

/** Rule 4: with no edition rows the week row's markers stand for the week's one implicit edition. */
export function legacyState(weekRow: WeekRowLike | undefined): "not_built" | EditionSendState {
  if (!weekRow) return "not_built";
  if (weekRow.sentAt != null) return "sent";
  if (weekRow.sendStartedAt != null) return "uncertain";
  return "fresh";
}

/** Warsaw ISO weekdays (1 = Monday) on which a week row's `sent_at` can only be a Tuesday-slot send. */
export const ORPHAN_WEEKDAYS: readonly number[] = [1, 2, 3, 4];

const weekdayFmt = new Intl.DateTimeFormat("en-US", { timeZone: DIGEST_TZ, weekday: "short" });
const WEEKDAY_NUMBER: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/**
 * A week whose edition rows are gone: no rows, yet either the Tuesday edition file `digest/<week>-2.md` exists or the
 * week row's `sent_at` (`weekSentAt`) lies in the same Warsaw ISO week on a Monday to Thursday, which only a Tuesday
 * send explains (a restore keeps `ai-digest.db` but not `editions.db`). A lone `-5.md` is the previous image's week
 * file, the legacy reading, never counted. `files` are names in `digest/`.
 */
export function orphanedEditions(week: string, rows: { week: string }[], files: string[], weekSentAt: string | null = null): number {
  if (rows.some((r) => r.week === week)) return 0;
  if (files.includes(`${week}-2.md`)) return 1;
  if (weekSentAt == null) return 0;
  const at = new Date(weekSentAt);
  if (Number.isNaN(at.getTime()) || isoWeek(at).label !== week) return 0;
  return ORPHAN_WEEKDAYS.includes(WEEKDAY_NUMBER[weekdayFmt.format(at)] ?? 0) ? 1 : 0;
}
