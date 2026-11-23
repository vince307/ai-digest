import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { E2eCrashProbe } from "@/components/reading-desk/e2e-crash";
import { EngineState } from "@/components/reading-desk/engine-state";
import { Card, LoadingState, StatTile } from "@/components/reading-desk/primitives";
import { isoWeek } from "../core/digest/week";
import { readEngineStatus, type EngineStatusResult } from "../core/status/dashboard";
import { formatWarsaw, formatWarsawShortDay, formatWeekLabel } from "../core/status/format";
import { readManualStatus } from "../core/manual/status";
import { readRunStatus } from "../core/status/runs";
import { readUsageStatus } from "../core/status/usage";
import { nextDigestAt, SCHEDULE } from "../core/status/schedule";
import { AlertTriangleIcon, CheckIcon, XCircleIcon } from "@/components/reading-desk/icons";
import { QueueSentences } from "./dashboard/queue-sentences";
import { ManualRun } from "./dashboard/manual-run";
import { toWire } from "./dashboard/manual-wire";
import { RunSummary } from "./dashboard/run-summary";
import { SourceList } from "./dashboard/source-list";
import { UsageCard } from "./dashboard/usage-card";
import { MetricStrip } from "./dashboard/metric-strip";
import { WatchFeature } from "./dashboard/watch-feature";
import { requireSession } from "./session";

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
        wszystkie OK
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

/** The only reader of the engine on this page: a request-time, session-checked, read-only pass. */
async function Dashboard() {
  await connection();
  await requireSession();
  const now = new Date();
  const engine = readEngineStatus(process.env, now);
  const runs = readRunStatus(process.env, { now });
  const usage = readUsageStatus(process.env, now);
  const manual = toWire(readManualStatus(process.env, now));
  const next = nextDigestAt(now);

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
      <div className="mt-4 grid items-start gap-4 nav:grid-cols-2">
        <RunSummary runs={runs} scheduled={manual.scheduled} />
        {engine.state === "ok" ? (
          <div className="grid gap-4">
            <QueueSentences status={engine} />
            <SourceList sources={engine.sources} />
          </div>
        ) : (
          <Card>
            <EngineState kind={engine.state} />
          </Card>
        )}
      </div>
      <div className="mt-4">
        {/* DESIGN-GAP: production-only panel, the package has no Signal layout for it; the kit's Dashboard sketch has the buttons and the log; the heading and the build helper copy are chosen here (change.md DESIGN-GAP 4 and 6). */}
        <Card title="Ręczny przebieg">
          <ManualRun initial={manual} />
        </Card>
      </div>
      <div className="mt-4">
        <UsageCard usage={usage} />
      </div>
    </>
  );
}

/** The eyebrow above the heading: the current ISO week in Europe/Warsaw. */
async function WeekLabel() {
  await connection();
  return formatWeekLabel(isoWeek(new Date()).label);
}

export default function Home() {
  return (
    <AppShell active="/">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <p className="font-mono text-small tracking-wide text-accent uppercase">
            <Suspense fallback={" "}>
              <WeekLabel />
            </Suspense>
          </p>
          <h1 className="font-display text-h1">Przegląd</h1>
        </div>
        <Link
          href="/items"
          className="inline-flex h-10 items-center rounded-sm border bg-surface px-4 text-small font-medium transition-colors duration-120 outline-none hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring focus-visible:outline-solid"
        >
          Wszystkie materiały ↗
        </Link>
      </div>
      <Suspense
        fallback={
          <Card>
            <LoadingState label="Wczytywanie…" />
          </Card>
        }
      >
        <Dashboard />
      </Suspense>
    </AppShell>
  );
}
