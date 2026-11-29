import { Card, EmptyState } from "@/components/reading-desk/primitives";
import { formatWarsaw } from "../../core/status/format";
import { runOutcome, type RunOutcome, type RunStatus, type RunView } from "../../core/status/runs";
import { EngineState } from "@/components/reading-desk/engine-state";
import { AlertTriangleIcon, CheckIcon, XCircleIcon } from "@/components/reading-desk/icons";
import { scheduledLine } from "./manual-copy";

// DESIGN-GAP: the kit names no run kinds or result words (SCREENS.md says "Zakończono / częściowy / błąd");
// „Dzienny” / „Piątkowy” / „Kontrola”, „Zakończono” / „Częściowo” / „Błąd” and „Jeszcze nie uruchomiono” are chosen
// here, with the image's short tag in mono muted (change.md DESIGN-GAP 1). The line shows the Polish kind word only
// (S-03 follow-up 11: no `daily`/`friday`/`check` token).
// The two digest runs are `friday`-mode records told apart by weekday (`RunStatus.slots`); „Wtorkowy” is listed only
// when a Tuesday record exists, and „Piątkowy” never shows a Tuesday one.
const KINDS = [
  { key: "daily", label: "Dzienny" },
  { key: "tuesday", label: "Wtorkowy" },
  { key: "friday", label: "Piątkowy" },
  { key: "check", label: "Kontrola" },
] as const;

function kindRun(runs: Extract<RunStatus, { state: "ok" }>, key: (typeof KINDS)[number]["key"]): RunView | undefined {
  return key === "tuesday" || key === "friday" ? runs.slots[key] : runs.runs[key];
}

const OUTCOME: Record<RunOutcome, { word: string; Icon: typeof CheckIcon; tone: string }> = {
  done: { word: "Zakończono", Icon: CheckIcon, tone: "text-success" },
  partial: { word: "Częściowo", Icon: AlertTriangleIcon, tone: "text-warning" },
  failed: { word: "Błąd", Icon: XCircleIcon, tone: "text-destructive" },
};

const ROW = "min-h-12 py-3";

// DESIGN-GAP: the kit has no error detail lines; „Powód: <tokens>”, „Krok: <name> (exit N)” and „pominięto: <name>”
// with a warning icon and muted text are chosen here, tokens and step names stay in English (change.md DESIGN-GAP 2).
// DESIGN-GAP: „Brak nowszego przebiegu — zapis przebiegów mógł się zatrzymać” (a run line whose record stopped) is the
// plan's copy, not the kit's (change.md DESIGN-GAP 9).
function detailLines(run: RunView): string[] {
  const lines: string[] = [];
  if (run.reasons.length > 0) lines.push(`Powód: ${run.reasons.join(", ")}`);
  for (const s of run.steps) {
    if (s.skipped) lines.push(`pominięto: ${s.name}`);
    else if (s.exit !== 0) lines.push(`Krok: ${s.name} (exit ${s.exit})`);
  }
  if (run.stale) lines.push("Brak nowszego przebiegu — zapis przebiegów mógł się zatrzymać");
  return lines;
}

function RunLine({ label, run }: { label: string; run: RunView | undefined }) {
  if (run === undefined) {
    return (
      <li className={ROW}>
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-semibold">{label}</span>
          <span className="text-text-muted">Jeszcze nie uruchomiono</span>
        </p>
      </li>
    );
  }
  const { word, Icon, tone } = OUTCOME[runOutcome(run)];
  const details = detailLines(run);
  return (
    <li className={ROW}>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-semibold">{label}</span>
        <span className="inline-flex items-center gap-1.5 self-center">
          <Icon className={`size-4 shrink-0 ${tone}`} />
          {word}
        </span>
        <span className="text-small text-text-muted">{formatWarsaw(run.endedAt)}</span>
        {run.appTag && <span className="ml-auto font-mono text-small text-text-muted">{run.appTag.slice(0, 7)}</span>}
      </p>
      {details.length > 0 && (
        <ul className="mt-1 space-y-1">
          {details.map((d) => (
            <li key={d} className="flex items-center gap-1.5 text-small text-text-muted">
              <AlertTriangleIcon className="size-4 shrink-0 text-warning" />
              {d}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * The latest run of each kind inside a `role="status"` region (the page has two: this one is static after render, the
 * manual section owns its own, because its state changes client-side). A scheduled run in progress is a `<p>` above the
 * rows, never an `<li>`.
 */
// DESIGN-GAP: the kit has no „run in progress” line for a scheduled run; „Trwa: <kind> od <time>” is chosen here (change.md DESIGN-GAP 5).
export function RunSummary({
  runs,
  scheduled = null,
}: {
  runs: RunStatus;
  scheduled?: { mode: string; at: string } | null;
}) {
  let body;
  if (runs.state === "busy" || runs.state === "unavailable") body = <EngineState kind={runs.state} />;
  else if (runs.state === "none") {
    // DESIGN-GAP: the kit has no no-run view; this copy is chosen (change.md DESIGN-GAP 6).
    body = (
      <EmptyState title="Brak zapisanych przebiegów" description="Pierwszy przebieg z harmonogramu pojawi się tutaj." />
    );
  } else {
    body = (
      <ul className="-my-3 divide-y">
        {KINDS.map((k) => ({ k, run: kindRun(runs, k.key) }))
          .filter(({ k, run }) => k.key !== "tuesday" || run !== undefined)
          .map(({ k, run }) => (
            <RunLine key={k.key} label={k.label} run={run} />
          ))}
      </ul>
    );
  }
  return (
    <Card title="Ostatnie przebiegi" role="status" aria-label="Ostatnie przebiegi">
      {scheduled !== null && (
        <p className="mb-3 text-small font-medium">{scheduledLine(scheduled.mode, scheduled.at)}</p>
      )}
      {body}
    </Card>
  );
}
