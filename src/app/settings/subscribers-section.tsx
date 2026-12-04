import { StatTile } from "@/components/reading-desk/primitives";
import { SUBSCRIBERS_INTRO } from "./copy";
import { RemoveSubscriber } from "./remove-subscriber";
import type { SubscribersView } from "./types";

// DESIGN-GAP 4 (newsletter-signup): the kit has no „Subskrybenci” card; two tiles, the intro and the removal field are ours.
// Counts only: the list of addresses is never shown (FR-028).
export function SubscribersSection({ view, readOnly = false }: { view: SubscribersView; readOnly?: boolean }) {
  return (
    <div className="space-y-4">
      <p className="text-small text-text-muted">{SUBSCRIBERS_INTRO}</p>
      <div className="grid gap-4 narrow:grid-cols-2">
        <StatTile label="Potwierdzeni" value={view.confirmed} />
        <StatTile label="Oczekujący" value={view.pending} />
      </div>
      <RemoveSubscriber readOnly={readOnly} />
    </div>
  );
}
