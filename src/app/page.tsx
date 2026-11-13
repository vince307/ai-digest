import { Suspense } from "react";
import { connection } from "next/server";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/reading-desk/primitives";
import { TopNav } from "@/components/reading-desk/top-nav";
import { readEngineStatus } from "../core/status/dashboard";
import { formatWarsawDay } from "../core/status/format";
import { readRunStatus } from "../core/status/runs";
import { nextDigestAt, SCHEDULE } from "../core/status/schedule";
import { EngineState } from "./dashboard/engine-state";
import { QueueSentences } from "./dashboard/queue-sentences";
import { RunSummary } from "./dashboard/run-summary";
import { SourceList } from "./dashboard/source-list";
import { logout } from "./logout";
import { requireSession } from "./session";

// DESIGN-GAP: the kit has no sign-out control; a ghost „Wyloguj” button at the right end of the nav row is chosen
// (change.md DESIGN-GAP 6/8), and the nav lists only „Przegląd” (the other screens do not exist yet).
const LINKS: [{ href: string; label: string }] = [{ href: "/", label: "Przegląd" }];

/** The only reader of the engine on this page: a request-time, session-checked, read-only pass. */
async function Dashboard() {
  await connection();
  await requireSession();
  const now = new Date();
  const engine = readEngineStatus(process.env, now);
  const runs = readRunStatus(process.env);
  const next = nextDigestAt(now);

  return (
    <>
      <div className="grid gap-8 md:grid-cols-2">
        <section aria-labelledby="next-heading">
          <h2 id="next-heading" className="mb-2 text-small text-text-muted">
            Następny digest
          </h2>
          {/* DESIGN-GAP: the kit says „fetch daily 07:00”; the timers run 05:00 / 06:00 (change.md DESIGN-GAP 7). */}
          <p className="font-display text-h2">
            {formatWarsawDay(next)} · <span className="font-mono tabular-nums">{SCHEDULE.fridayAt}</span>
          </p>
          <p className="mt-1 text-small text-text-muted">
            {SCHEDULE.tz} · pobieranie codziennie o {SCHEDULE.dailyAt} (wg harmonogramu)
          </p>
        </section>
        <RunSummary runs={runs} />
      </div>
      {engine.state === "ok" ? (
        <>
          <QueueSentences status={engine} />
          <SourceList sources={engine.sources} />
        </>
      ) : (
        <div className="my-8">
          <EngineState kind={engine.state} />
        </div>
      )}
    </>
  );
}

export default function Home() {
  return (
    <>
      <TopNav
        active="/"
        links={LINKS}
        end={
          <form action={logout}>
            <Button type="submit" variant="ghost" size="sm" className="h-11">
              Wyloguj
            </Button>
          </form>
        }
      />
      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        <h1 className="mb-8 font-display text-h1">Przegląd</h1>
        <Suspense fallback={<LoadingState label="Wczytywanie…" />}>
          <Dashboard />
        </Suspense>
      </main>
    </>
  );
}
