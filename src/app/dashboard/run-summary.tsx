import { EmptyState } from "@/components/reading-desk/primitives";
import { formatWarsaw } from "../../core/status/format";
import { runOutcome, type RunOutcome, type RunStatus, type RunView } from "../../core/status/runs";
import { EngineState } from "@/components/reading-desk/engine-state";
import { AlertTriangle, CheckIcon, XCircle } from "./icons";

// DESIGN-GAP: the kit names no run kinds or result words (SCREENS.md says "Zakończono / częściowy / błąd");
// „Dzienny” / „Piątkowy” / „Kontrola”, „Zakończono” / „Częściowo” / „Błąd” and „Jeszcze nie uruchomiono” are chosen
// here, with the engine's short tag in mono muted (change.md DESIGN-GAP 1).
const KINDS = [
  { mode: "daily", label: "Dzienny" },
  { mode: "friday", label: "Piątkowy" },
  { mode: "check", label: "Kontrola" },
] as const;

const OUTCOME: Record<RunOutcome, { word: string; Icon: typeof CheckIcon }> = {
  done: { word: "Zakończono", Icon: CheckIcon },
  partial: { word: "Częściowo", Icon: AlertTriangle },
  failed: { word: "Błąd", Icon: XCircle },
};

// DESIGN-GAP: the kit has no error detail lines; „Powód: <tokens>”, „Krok: <name> (exit N)” and „pominięto: <name>”
// with a warning icon and muted text are chosen here, tokens and step names stay in English (change.md DESIGN-GAP 2).
function detailLines(run: RunView): string[] {
  const lines: string[] = [];
  if (run.reasons.length > 0) lines.push(`Powód: ${run.reasons.join(", ")}`);
  for (const s of run.steps) {
    if (s.skipped) lines.push(`pominięto: ${s.name}`);
    else if (s.exit !== 0) lines.push(`Krok: ${s.name} (exit ${s.exit})`);
  }
  return lines;
}

function RunLine({ label, mode, run }: { label: string; mode: string; run: RunView | undefined }) {
  if (run === undefined) {
    return (
      <li className="border-b py-3">
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className="font-semibold">{label}</span>
          <span className="font-mono text-small text-text-muted">{mode}</span>
          <span className="text-text-muted">Jeszcze nie uruchomiono</span>
        </p>
      </li>
    );
  }
  const { word, Icon } = OUTCOME[runOutcome(run)];
  const details = detailLines(run);
  return (
    <li className="border-b py-3">
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className="font-semibold">{label}</span>
        <span className="font-mono text-small text-text-muted">{mode}</span>
        <span className="inline-flex items-center gap-1.5">
          <Icon />
          {word}
        </span>
        <span className="text-small text-text-muted">{formatWarsaw(run.endedAt)}</span>
        {run.appTag && <span className="font-mono text-small text-text-muted">{run.appTag.slice(0, 7)}</span>}
      </p>
      {details.length > 0 && (
        <ul className="mt-1 space-y-1">
          {details.map((d) => (
            <li key={d} className="flex items-center gap-1.5 text-small text-text-muted">
              <AlertTriangle />
              {d}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** The latest run of each kind inside the page's one `role="status"` region. */
export function RunSummary({ runs }: { runs: RunStatus }) {
  let body;
  if (runs.state === "busy" || runs.state === "unavailable") body = <EngineState kind={runs.state} />;
  else if (runs.state === "none") {
    // DESIGN-GAP: the kit has no no-run view; this copy is chosen (change.md DESIGN-GAP 6).
    body = (
      <EmptyState title="Brak zapisanych przebiegów" description="Pierwszy przebieg z harmonogramu pojawi się tutaj." />
    );
  } else {
    body = (
      <ul className="border-t">
        {KINDS.map((k) => (
          <RunLine key={k.mode} label={k.label} mode={k.mode} run={runs.runs[k.mode]} />
        ))}
      </ul>
    );
  }
  return (
    <section role="status" aria-label="Ostatnie przebiegi">
      <h2 className="mb-2 text-small text-text-muted">Ostatnie przebiegi</h2>
      {body}
    </section>
  );
}
