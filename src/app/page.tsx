import { Suspense, type ReactNode } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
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
import { requireSession } from "./session";

/** The short muted line an engine-dependent tile shows while the engine cannot be read (the full state is below). */
const PLACEHOLDER = { busy: "Silnik pracuje", unavailable: "Niedostępne" } as const;

/** `W46` of an ISO week label (`2026-W46`); the label itself when it has another shape. */
const shortWeek = (week: string): string => /-(W\d{2})$/.exec(week)?.[1] ?? week;

function LastDigestTile({ engine }: { engine: EngineStatusResult }) {
  if (engine.state !== "ok")
    return <StatTile label="Ostatni digest" value="—" detail={PLACEHOLDER[engine.state]} muted />;
  const last = engine.lastDigest;
  if (last === null) return <StatTile label="Ostatni digest" value="Brak" detail="Jeszcze nie zbudowano" />;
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
  return <StatTile label="Ostatni digest" value={shortWeek(last.week)} detail={detail} />;
}

function SourcesTile({ engine }: { engine: EngineStatusResult }) {
  if (engine.state !== "ok") return <StatTile label="Źródła" value="—" detail={PLACEHOLDER[engine.state]} muted />;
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
  return <StatTile label="Źródła" value={engine.sources.length} detail={detail} />;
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
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <LastDigestTile engine={engine} />
        {/* DESIGN-GAP: the kit says „fetch daily 07:00”; the timers run 05:00 / 06:00 (change.md DESIGN-GAP 7). */}
        <StatTile
          label="Następny digest"
          value={formatWarsawShortDay(next)}
          detail={`${SCHEDULE.fridayAt} · pobieranie codziennie o ${SCHEDULE.dailyAt}`}
        />
        {engine.state === "ok" ? (
          <StatTile
            label="Do następnego digestu"
            value={engine.counts.total}
            detail={`${engine.counts.watch} warto obejrzeć`}
          />
        ) : (
          <StatTile label="Do następnego digestu" value="—" detail={PLACEHOLDER[engine.state]} muted />
        )}
        <SourcesTile engine={engine} />
      </div>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2">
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
        {/* DESIGN-GAP: the kit's Dashboard sketch has the buttons and the log; the heading and the build helper copy are chosen here (change.md DESIGN-GAP 4 and 6). */}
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
      <div className="mb-6">
        <p className="text-small tracking-wide text-text-muted uppercase">
          <Suspense fallback={" "}>
            <WeekLabel />
          </Suspense>
        </p>
        <h1 className="font-display text-h1">Przegląd</h1>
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
