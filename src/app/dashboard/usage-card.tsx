import { Card, StatTile } from "@/components/reading-desk/primitives";
import { countCalls, formatTokens, formatUsd, plPlural, tokensOrDash, usdOrDash } from "@/lib/usage-format";
import type { UsageFigure, UsageStatus } from "../../core/status/usage";

// DESIGN-GAP 18 (usage-metering, change.md): the board has no usage card. „Zużycie Claude” with three tiles (dziś,
// ostatni nocny przebieg, ten tydzień), a per-source list for seven days and two notes is this run's proposal. Every
// USD figure is the SDK's API-price estimate, never a bill: the note says so.
export const USAGE_TITLE = "Zużycie Claude";
export const USD_NOTE =
  "Kwoty w USD to równowartość ceny API, nie rachunek: subskrypcja nie nalicza opłat za wywołanie.";
export const NO_MODEL_NOTE = "Budowanie digestu i wysyłka nie wywołują modelu: ich koszt to zero.";

const PLACEHOLDER = { none: "Brak pomiarów", busy: "Silnik pracuje", unavailable: "Niedostępne" } as const;

const SOURCE_LABEL: Record<string, string> = {
  summarise: "streszczenia filmów",
  summarise_post: "streszczenia wpisów",
  chat: "rozmowy",
  share: "notatki dla zespołu",
  preview: "podglądy promptów",
};

const figureDetail = (f: UsageFigure): string =>
  `${countCalls(f.calls)}${f.unmeasured > 0 ? `, ${f.unmeasured} bez pomiaru` : ""}`;

/** Today's tokens of the day pool with the USD estimate; the dash stands for an unknown count. */
function todayValue(today: { tokens: number; calls: number; unmeasured: number; pool: number | null }): string {
  return `${tokensOrDash(today)}${today.pool === null ? "" : ` / ${formatTokens(today.pool)}`}`;
}

/** The „Zużycie Claude” card over `readUsageStatus`; it never throws and shows a muted tile when the figures cannot be read. */
export function UsageCard({ usage }: { usage: UsageStatus }) {
  if (usage.state !== "ok") {
    return (
      <Card title={USAGE_TITLE} id="usage">
        <StatTile label="Zużycie" value="—" detail={PLACEHOLDER[usage.state]} muted />
        <p className="mt-3 text-small text-text-muted">
          {USD_NOTE} {NO_MODEL_NOTE}
        </p>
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
          detail={`${usdOrDash(today)} · ${figureDetail(today)}`}
        />
        {lastRun ? (
          <StatTile
            label="Ostatni nocny przebieg"
            value={tokensOrDash(lastRun)}
            detail={`${usdOrDash(lastRun)} · ${figureDetail(lastRun)}${lastRun.failed > 0 ? `, ${lastRun.failed} ${plPlural(lastRun.failed, "nieudane", "nieudane", "nieudanych")}` : ""}`}
          />
        ) : (
          <StatTile label="Ostatni nocny przebieg" value="—" detail="Brak wywołań" muted />
        )}
        <StatTile
          label={`Tydzień ${week.label.replace(/^\d{4}-/, "")}: koszt streszczeń`}
          value={week.digestCostUsd === null ? "—" : formatUsd(week.digestCostUsd)}
          detail={
            <span>
              ostatnia udana próba, {week.summaries}/{week.items} streszczeń
              {week.allAttempts ? ` · wszystkie próby ${usdOrDash(week.allAttempts)}` : ""}
            </span>
          }
          muted={week.digestCostUsd === null}
        />
      </div>
      {bySource.length > 0 && (
        <div>
          <h3 className="mb-2 text-small font-semibold">Ostatnie 7 dni według źródła</h3>
          <ul className="space-y-1 text-small">
            {bySource.map((r) => (
              <li key={r.source} className="flex flex-wrap items-baseline gap-x-3" data-usage-source={r.source}>
                <span className="font-semibold">{SOURCE_LABEL[r.source] ?? r.source}</span>
                <span className="text-text-muted tabular-nums">
                  {tokensOrDash(r.totals)} tokenów · {usdOrDash(r.totals)} · {figureDetail(r.totals)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-small text-text-muted">
        {USD_NOTE} {NO_MODEL_NOTE}
      </p>
    </Card>
  );
}
