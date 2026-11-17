import { formatTokens, formatUsd } from "@/lib/usage-format";
import type { MeterView, UsageView } from "./types";

// DESIGN-GAP 18 (usage-metering, change.md): the kit has no token meter. Two plain lines between the refusal block and
// the composer, the pool in tokens and the day's USD estimate with the not-a-bill note, are this run's proposal.
export const METER_UNAVAILABLE = "Zużycie: niedostępne.";
export const METER_USD_NOTE = "równowartość ceny API, subskrypcja nie nalicza opłat za wywołanie";

/** `12 400 / 200 000` or `— / 200 000` when the SDK reported no count (never 0 for an unknown one). */
export function meterText(m: MeterView): string {
  return `${m.tokens === null ? "—" : formatTokens(m.tokens)} / ${formatTokens(m.pool)}`;
}

/** The USD line: the figure with the note, or the dash with the same note when the cost is unknown. */
export function costText(costUsd: number | null): string {
  return `${costUsd === null ? "—" : formatUsd(costUsd)} (${METER_USD_NOTE})`;
}

/** The thread and day usage meter; the numbers refresh with the page (`router.refresh()` after a turn). */
export function UsageMeter({ usage }: { usage: UsageView }) {
  if (usage === "unavailable") {
    return (
      <p className="text-small text-text-muted" data-chat-usage="unavailable">
        {METER_UNAVAILABLE}
      </p>
    );
  }
  return (
    <div className="space-y-1 text-small text-text-muted" data-chat-usage="ok">
      {usage.thread && (
        <p data-chat-usage-thread>
          Ta rozmowa: <span className="tabular-nums">{meterText(usage.thread)}</span> tokenów
        </p>
      )}
      <p data-chat-usage-day>
        Dziś: <span className="tabular-nums">{meterText(usage.day)}</span> tokenów, {costText(usage.costUsd)}
      </p>
    </div>
  );
}
