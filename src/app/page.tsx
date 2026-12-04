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
import { readUsageStatus, redactUsage } from "../core/status/usage";
import { nextDigest } from "../core/status/schedule";
import { demoTileFor } from "./dashboard/demo-tile";
import { DemoStrip } from "@/components/reading-desk/demo-strip";
import { ManualRun } from "./dashboard/manual-run";
import { toDemoWire, toWire } from "./dashboard/manual-wire";
import { requireViewer } from "./session";
import { DashboardView } from "./dashboard/dashboard-view";

/**
 * The only reader of the engine on this page: a request-time, session-checked, read-only pass. A demo visitor gets the
 * same page with the redacted shapes built here on the server (no USD, no manual-run log, no controls); the strip is
 * drawn by this guarded component because the static shell cannot know the role (demo-account plan-review F1).
 */
async function Dashboard() {
  await connection();
  const { role } = await requireViewer();
  const demo = role === "demo";
  const now = new Date();
  const engine = readEngineStatus(process.env, now);
  const runs = readRunStatus(process.env, { now });
  const usageRead = readUsageStatus(process.env, now);
  const usage = demo ? redactUsage(usageRead) : usageRead;
  const plan = readPlanStatus(process.env, now, {});
  const manualStatus = readManualStatus(process.env, now);
  const manual = demo ? toDemoWire(manualStatus) : toWire(manualStatus);
  const next = nextDigest(now, { tuesday: engine.state === "ok" && engine.tuesday });

  return (
    <>
      {demo && <DemoStrip />}
      <DashboardView
        engine={engine}
        runs={runs}
        usage={usage}
        plan={plan}
        scheduled={manual.scheduled}
        next={next.at}
        nextSlot={next.slot}
        manualRun={<ManualRun initial={manual} readOnly={demo} />}
        demoTile={demoTileFor(process.env, role, now)}
      />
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
