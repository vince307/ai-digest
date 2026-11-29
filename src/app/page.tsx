import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { isoWeek } from "../core/digest/week";
import { readEngineStatus } from "../core/status/dashboard";
import { formatWeekLabel } from "../core/status/format";
import { readManualStatus } from "../core/manual/status";
import { readRunStatus } from "../core/status/runs";
import { readPlanStatus } from "../core/status/plan";
import { readUsageStatus } from "../core/status/usage";
import { nextDigest } from "../core/status/schedule";
import { ManualRun } from "./dashboard/manual-run";
import { toWire } from "./dashboard/manual-wire";
import { requireOwner } from "./session";
import { DashboardView } from "./dashboard/dashboard-view";

/** The only reader of the engine on this page: a request-time, session-checked, read-only pass. */
async function Dashboard() {
  await connection();
  await requireOwner();
  const now = new Date();
  const engine = readEngineStatus(process.env, now);
  const runs = readRunStatus(process.env, { now });
  const usage = readUsageStatus(process.env, now);
  const plan = readPlanStatus(process.env, now, {});
  const manual = toWire(readManualStatus(process.env, now));
  const next = nextDigest(now, { tuesday: engine.state === "ok" && engine.tuesday });

  return (
    <DashboardView
      engine={engine}
      runs={runs}
      usage={usage}
      plan={plan}
      scheduled={manual.scheduled}
      next={next.at}
      nextSlot={next.slot}
      manualRun={<ManualRun initial={manual} />}
    />
  );
}

/** The eyebrow above the heading: the current ISO week in Europe/Warsaw. */
async function WeekLabel() {
  await connection();
  return formatWeekLabel(isoWeek(new Date()).label);
}

export default function Home() {
  return (
    <AppShell active="/" role="owner">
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
