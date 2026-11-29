import type { ReactNode } from "react";
import { E2eCrashProbe } from "@/components/reading-desk/e2e-crash";
import { EngineState } from "@/components/reading-desk/engine-state";
import { Card, StatTile } from "@/components/reading-desk/primitives";
import { AlertTriangleIcon, CheckIcon, XCircleIcon } from "@/components/reading-desk/icons";
import type { EngineStatusResult } from "../../core/status/dashboard";
import { formatWarsaw, formatWarsawShortDay } from "../../core/status/format";
import type { RunStatus } from "../../core/status/runs";
import { SCHEDULE } from "../../core/status/schedule";
import type { PlanStatus } from "../../core/status/plan";
import type { UsageStatus } from "../../core/status/usage";
import type { WireStatus } from "./manual-copy";
import { QueueSentences } from "./queue-sentences";
import { RunSummary } from "./run-summary";
import { ProblemSources } from "./problem-sources";
import { UsageCard } from "./usage-card";
import { MetricStrip } from "./metric-strip";
import { WatchFeature } from "./watch-feature";

/** The short muted line an engine-dependent tile shows while the engine cannot be read (the full state is below). */
const PLACEHOLDER = { busy: "Silnik pracuje", unavailable: "Niedostępne" } as const;

/** `W46` of an ISO week label (`2026-W46`); the label itself when it has another shape. */
const shortWeek = (week: string): string => /-(W\d{2})$/.exec(week)?.[1] ?? week;

function LastDigestTile({ engine }: { engine: EngineStatusResult }) {
  if (engine.state !== "ok")
    return <StatTile variant="cell" label="Ostatni digest" value="—" detail={PLACEHOLDER[engine.state]} muted />;
  const last = engine.lastDigest;
  if (last === null)
    return <StatTile variant="cell" label="Ostatni digest" value="Brak" detail="Jeszcze nie zbudowano" />;
  let detail: ReactNode;
  if (last.send.kind === "sent")
    detail = (
      <>
        <CheckIcon className="size-4 shrink-0 text-success" />
        wysłany {formatWarsaw(last.send.at)}
      </>
    );
  else
    detail = (
      <>
        <AlertTriangleIcon className="size-4 shrink-0 text-warning" />
        {last.send.kind === "uncertain" ? "wysyłka niepotwierdzona" : "niewysłany"}
      </>
    );
  return <StatTile variant="cell" label="Ostatni digest" value={shortWeek(last.week)} detail={detail} />;
}

function SourcesTile({ engine }: { engine: EngineStatusResult }) {
  if (engine.state !== "ok")
    return <StatTile variant="cell" label="Aktywne źródła" value="—" detail={PLACEHOLDER[engine.state]} muted />;
  const failed = engine.sources.filter((s) => s.state === "failed").length;
  const empty = engine.sources.filter((s) => s.state === "empty").length;
  const bad = failed + empty;
  const never = engine.sources.filter((s) => s.state === "never").length;
  const detail =
    bad === 0 && never === 0 ? (
      <>
        <CheckIcon className="size-4 shrink-0 text-success" />
        Wszystkie działają poprawnie
      </>
    ) : bad === 0 ? (
      <>
        <AlertTriangleIcon className="size-4 shrink-0 text-warning" />
        {never} bez sprawdzenia
      </>
    ) : (
      <>
        {failed > 0 ? (
          <XCircleIcon className="size-4 shrink-0 text-destructive" />
        ) : (
          <AlertTriangleIcon className="size-4 shrink-0 text-warning" />
        )}
        {bad} z błędem
      </>
    );
  return <StatTile variant="cell" label="Aktywne źródła" value={engine.sources.length} detail={detail} />;
}

function StatTileNext({ next }: { next: Date }) {
  // DESIGN-GAP: the kit says „fetch daily 07:00”; the timers run 05:00 / 06:00 (change.md DESIGN-GAP 7).
  return (
    <StatTile
      variant="cell"
      label="Następny digest"
      value={formatWarsawShortDay(next)}
      detail={`${SCHEDULE.fridayAt} · pobieranie codziennie o ${SCHEDULE.dailyAt}`}
    />
  );
}

/** The dashboard body over already-read values; the page reads, this renders (so a test can pin the degraded states). `manualRun` is the client leaf, passed in. */
export function DashboardView({
  engine,
  runs,
  usage,
  plan,
  scheduled,
  next,
  manualRun,
}: {
  engine: EngineStatusResult;
  runs: RunStatus;
  usage: UsageStatus;
  plan: PlanStatus;
  scheduled: WireStatus["scheduled"];
  next: Date;
  manualRun: ReactNode;
}) {
  return (
    <>
      <E2eCrashProbe />
      {engine.state === "ok" && <WatchFeature watch={engine.counts.watch} />}
      <div className={engine.state === "ok" ? "mt-4" : undefined}>
        <MetricStrip>
          <StatTileNext next={next} />
          {engine.state === "ok" ? (
            <StatTile
              variant="cell"
              label="Do następnego digestu"
              value={engine.counts.total}
              detail={`${engine.counts.watch} warto obejrzeć`}
            />
          ) : (
            <StatTile variant="cell" label="Do następnego digestu" value="—" detail={PLACEHOLDER[engine.state]} muted />
          )}
          <LastDigestTile engine={engine} />
          <SourcesTile engine={engine} />
        </MetricStrip>
      </div>
      <div className="mt-4 grid gap-4 nav:grid-cols-2">
        <RunSummary runs={runs} scheduled={scheduled} />
        {engine.state === "ok" ? (
          <QueueSentences status={engine} />
        ) : (
          <Card>
            <EngineState kind={engine.state} />
          </Card>
        )}
      </div>
      {engine.state === "ok" && (
        <div className="mt-4">
          <ProblemSources sources={engine.sources} />
        </div>
      )}
      <div className="mt-4">
        {/* DESIGN-GAP: production-only panel, the package has no Signal layout for it; the kit's Dashboard sketch has the buttons and the log; the heading and the build helper copy are chosen here (change.md DESIGN-GAP 4 and 6). */}
        <Card title="Ręczny przebieg">{manualRun}</Card>
      </div>
      <div className="mt-4">
        <UsageCard usage={usage} plan={plan} />
      </div>
    </>
  );
}
