import { Card, StatTile } from "@/components/reading-desk/primitives";
import {
  countCalls,
  formatAge,
  formatPercent,
  formatTokens,
  formatUsd,
  plPlural,
  tokensOrDash,
  usdOrDash,
} from "@/lib/usage-format";
import { warsawClock, warsawWeekdayClock } from "@/lib/warsaw-clock";
import type { PlanStatus, PlanWindowView } from "../../core/status/plan";
import type { DemoUsageFigure, DemoUsageStatus, UsageFigure, UsageStatus } from "../../core/status/usage";

// DESIGN-GAP 18 (usage-metering, change.md): the board has no usage card. „Zużycie Claude” with three tiles (dziś,
// ostatni nocny przebieg, ten tydzień), a per-source list for seven days and two notes is this run's proposal. Every
// USD figure is the SDK's API-price estimate, never a bill: the note says so.
export const USAGE_TITLE = "Zużycie Claude";
export const USD_NOTE =
  "Kwoty w USD to równowartość ceny API, nie rachunek: subskrypcja nie nalicza opłat za wywołanie.";
export const NO_MODEL_NOTE = "Budowanie digestu i wysyłka nie wywołują modelu: ich koszt to zero.";
// DESIGN-GAP 18 (plan-usage-meter, change.md): the two plan-window tiles („Plan: okno 5 h”, „Plan: okno 7 dni”), their
// details („odczyt sprzed …”, „nieaktualny odczyt sprzed …”, „brak odczytu”), the note under them and the week tile's
// „koszt znany dla …” are proposed copy awaiting the owner's acceptance (Progress row 4.6).
export const PLAN_NOTE =
  "Odczyt pochodzi z ostatniego wywołania Claude przez aplikację; użycie poza nią zmienia plan bez śladu tutaj.";

const PLACEHOLDER = { none: "Brak pomiarów", busy: "Silnik pracuje", unavailable: "Niedostępne" } as const;

const PLAN_TILES = [
  { window: "five_hour", label: "Plan: okno 5 h", clock: warsawClock },
  { window: "seven_day", label: "Plan: okno 7 dni", clock: warsawWeekdayClock },
] as const;

function planDetail(v: PlanWindowView, clock: (d: Date) => string | null, state: PlanStatus["state"]): string {
  // A store that cannot be read says so; only an absent store (and a store with no figure for the window) is „brak odczytu”.
  if (state === "busy" || state === "unavailable") return PLACEHOLDER[state];
  if (v.freshness === "unknown" || v.ageMs === null) return "brak odczytu";
  const reset = v.resetsAt ? clock(v.resetsAt) : null;
  const age = `${v.freshness === "stale" ? "nieaktualny odczyt" : "odczyt"} sprzed ${formatAge(v.ageMs)}`;
  return reset ? `${age} · reset ${reset}` : age;
}

/** The two plan-window tiles and their note; each tile sits in a wrapper that carries the window and its freshness. */
function PlanTiles({ plan }: { plan: PlanStatus }) {
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-2">
        {PLAN_TILES.map(({ window, label, clock }) => {
          const v = plan.windows[window];
          return (
            <div key={window} data-plan-window={window} data-plan-freshness={v.freshness} data-plan-store={plan.state}>
              <StatTile
                label={label}
                value={formatPercent(v.freshness === "unknown" ? null : v.utilization)}
                detail={planDetail(v, clock, plan.state)}
                muted={v.freshness !== "fresh"}
              />
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-small text-text-muted">{PLAN_NOTE}</p>
    </div>
  );
}

const SOURCE_LABEL: Record<string, string> = {
  summarise: "streszczenia filmów",
  summarise_post: "streszczenia wpisów",
  chat: "rozmowy",
  share: "notatki dla zespołu",
  preview: "podglądy promptów",
};

const figureDetail = (f: DemoUsageFigure): string =>
  `${countCalls(f.calls)}${f.unmeasured > 0 ? `, ${f.unmeasured} bez pomiaru` : ""}`;

/** Today's tokens of the day pool with the USD estimate; the dash stands for an unknown count. */
function todayValue(today: { tokens: number; calls: number; unmeasured: number; pool: number | null }): string {
  return `${tokensOrDash(today)}${today.pool === null ? "" : ` / ${formatTokens(today.pool)}`}`;
}

/** The USD part of a detail line, or "" for a demo figure (its type has no cost field); the dash stands for an unknown count. */
const usdPart = (f: UsageFigure | DemoUsageFigure): string => ("costUsd" in f ? `${usdOrDash(f)} · ` : "");

/**
 * The „Zużycie Claude” card over `readUsageStatus`; it never throws and shows a muted tile when the figures cannot be
 * read. For a demo visitor (`redactUsage`) every USD clause and the USD note are absent: the shape has no amount to show.
 */
export function UsageCard({ usage, plan }: { usage: UsageStatus | DemoUsageStatus; plan: PlanStatus }) {
  const demo = "demo" in usage;
  const note = demo ? NO_MODEL_NOTE : `${USD_NOTE} ${NO_MODEL_NOTE}`;
  if (usage.state !== "ok") {
    return (
      <Card title={USAGE_TITLE} id="usage" className="space-y-4">
        <StatTile label="Zużycie" value="—" detail={PLACEHOLDER[usage.state]} muted />
        <PlanTiles plan={plan} />
        <p className="mt-3 text-small text-text-muted">{note}</p>
      </Card>
    );
  }
  const { today, lastRun, week, bySource } = usage;
  return (
    <Card title={USAGE_TITLE} id="usage" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label="Dziś (czat, notatki, podglądy)"
          value={todayValue(today)}
          detail={`${usdPart(today)}${figureDetail(today)}`}
        />
        {lastRun ? (
          <StatTile
            label="Ostatni nocny przebieg"
            value={tokensOrDash(lastRun)}
            detail={`${usdPart(lastRun)}${figureDetail(lastRun)}${lastRun.failed > 0 ? `, ${lastRun.failed} ${plPlural(lastRun.failed, "nieudane", "nieudane", "nieudanych")}` : ""}`}
          />
        ) : (
          <StatTile label="Ostatni nocny przebieg" value="—" detail="Brak wywołań" muted />
        )}
        {"digestCostUsd" in week ? (
          <StatTile
            label={`Tydzień ${week.label.replace(/^\d{4}-/, "")}: koszt streszczeń`}
            value={week.digestCostUsd === null ? "—" : formatUsd(week.digestCostUsd)}
            detail={
              <span>
                ostatnia udana próba, {week.summaries}/{week.items} streszczeń
                {week.known < week.summaries ? `, koszt znany dla ${week.known}` : ""}
                {week.allAttempts ? ` · wszystkie próby ${usdOrDash(week.allAttempts)}` : ""}
              </span>
            }
            muted={week.digestCostUsd === null}
          />
        ) : (
          <StatTile
            label={`Tydzień ${week.label.replace(/^\d{4}-/, "")}: streszczenia`}
            value={`${week.summaries}/${week.items}`}
            detail="streszczeń gotowych w tym tygodniu"
          />
        )}
      </div>
      <PlanTiles plan={plan} />
      {bySource.length > 0 && (
        <div>
          <h3 className="mb-2 text-small font-semibold">Ostatnie 7 dni według źródła</h3>
          <ul className="space-y-1 text-small">
            {bySource.map((r) => (
              <li key={r.source} className="flex flex-wrap items-baseline gap-x-3" data-usage-source={r.source}>
                <span className="font-semibold">{SOURCE_LABEL[r.source] ?? r.source}</span>
                <span className="text-text-muted tabular-nums">
                  {tokensOrDash(r.totals)} tokenów · {usdPart(r.totals)}
                  {figureDetail(r.totals)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-small text-text-muted">{note}</p>
    </Card>
  );
}
