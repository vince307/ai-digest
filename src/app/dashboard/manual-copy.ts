// Copy and pure rules of the „Ręczny przebieg” section. Client-safe: type-only imports from the engine (the wire types
// are the server view with dates already formatted by `manual-wire.ts`).
import type { Outcome } from "../../core/manual/status";
import type { Reason } from "../../../deploy/manual-fixtures";

export type ManualRunKind = "fetch" | "build-digest";

/** One manual run as the page and `GET /api/manual-run` carry it: strings only, the date already in Warsaw time. */
export interface WireRun {
  id: string;
  kind: ManualRunKind | null;
  outcome: Outcome;
  reason: Reason | null;
  /** `8 lis, 07:02` of the end (else start, else request), or null. */
  at: string | null;
  log: string | null;
}

export interface WireStatus {
  installed: boolean;
  latest: WireRun | null;
  /** The scheduled run in progress: its mode word and the formatted start. */
  scheduled: { mode: string; at: string } | null;
}

// DESIGN-GAP: the kit has no conflict state; the refusal wording is chosen here (change.md DESIGN-GAP 1).
export const REASON_COPY: Record<Reason, string> = {
  "scheduled-run-active": "trwa przebieg z harmonogramu",
  "schedule-soon": "za chwilę rusza przebieg z harmonogramu",
  "schedule-unknown": "nie udało się odczytać harmonogramu",
  cooldown: "poprzedni ręczny przebieg skończył się przed chwilą",
  stale: "żądanie czekało zbyt długo na serwer",
  timeout: "przekroczono czas",
  wrapper: "błąd uruchomienia na serwerze",
};

// DESIGN-GAP: the kit shows only „Zakończono”; the queued / not picked up / unknown / not installed copy is chosen here
// (change.md DESIGN-GAP 2 and 3).
export const NOT_INSTALLED_COPY = "Ręczne uruchamianie nie jest włączone na serwerze.";

/** What the action itself answered when it wrote no request (the portal refused before the server was asked). */
export const REQUEST_REFUSAL_COPY = {
  not_installed: NOT_INSTALLED_COPY,
  busy: "Poprzednie żądanie jeszcze trwa.",
  scheduled: "Trwa przebieg z harmonogramu.",
  io: "Nie udało się zapisać żądania.",
} as const;

// DESIGN-GAP: the kit has no editions; the helper names the Friday edition because the manual kind runs `build-digest`
// with no flag (change.md DESIGN-GAP).
export const BUILD_HELPER = "Budowanie zapisuje piątkowe wydanie digestu. Wysyłka wymaga osobnej akcji.";

const SCHEDULED_WORDS: Record<string, string> = {
  daily: "Dzienny",
  friday: "Piątkowy",
  tuesday: "Wtorkowy",
  check: "Kontrola",
  backup: "Kopia",
};

/** `Trwa: Dzienny od 07:00`; an unmapped mode word reads as a run from the schedule. */
export function scheduledLine(mode: string, at: string): string {
  const word = SCHEDULED_WORDS[mode];
  return word ? `Trwa: ${word} od ${at}` : `Trwa: przebieg z harmonogramu od ${at}`;
}

/**
 * Why both buttons are off while a scheduled run holds the lock, said inside the section (the „Trwa: …” line stands in
 * the runs card, a screen above on a phone); null otherwise, and when not installed (that line already explains).
 */
export function scheduledNote(status: WireStatus): string | null {
  return status.installed && status.scheduled !== null ? REQUEST_REFUSAL_COPY.scheduled : null;
}

/** The status line of a run, or null when the section has nothing to say. */
export function runLine(run: WireRun | null, waitingForId?: string | null): string | null {
  if (waitingForId && (run === null || run.id < waitingForId)) return "Czeka na serwer";
  if (run === null) return null;
  const at = run.at ?? "—";
  switch (run.outcome) {
    case "pending":
      return "Czeka na serwer";
    case "not_picked_up":
      return "Serwer nie podjął żądania.";
    case "running":
      return "W toku";
    case "unknown":
      return "Stan nieznany";
    case "done":
      return `Zakończono · ${at}`;
    case "partial":
      return `Częściowo · ${at}`;
    case "failed":
      return `Błąd · ${at}`;
    case "refused":
      return `Odmówiono: ${run.reason ? REASON_COPY[run.reason] : "—"}`;
  }
}

/** Whether a state still changes by itself, so the leaf keeps polling. */
export function isNonTerminal(status: WireStatus, waitingForId: string | null): boolean {
  if (status.scheduled !== null) return true;
  const run = status.latest;
  if (waitingForId && (run === null || run.id < waitingForId)) return true;
  return run !== null && (run.outcome === "pending" || run.outcome === "running");
}

/** The one rule for both buttons: off while a manual run is queued (an orphan past the bound is not) or running, a scheduled run is fresh, or not installed. */
export function actionsDisabled(status: WireStatus): boolean {
  if (!status.installed) return true;
  if (status.scheduled !== null) return true;
  const o = status.latest?.outcome;
  return o === "pending" || o === "running";
}
