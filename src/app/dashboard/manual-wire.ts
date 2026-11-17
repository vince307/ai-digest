import type { ManualStatus } from "../../core/manual/status";
import { formatWarsaw } from "../../core/status/format";
import type { WireStatus } from "./manual-copy";

/** The server view of the manual section as strings (dates in Warsaw time), shared by the page and the route. */
export function toWire(s: ManualStatus): WireStatus {
  const scheduled = s.scheduled === null ? null : { mode: s.scheduled.mode, at: formatWarsaw(s.scheduled.started) };
  if (!s.installed) return { installed: false, latest: null, scheduled };
  const r = s.latest;
  if (r === null) return { installed: true, latest: null, scheduled };
  const when = r.ended ?? r.started ?? r.requested;
  return {
    installed: true,
    latest: {
      id: r.id,
      kind: r.kind,
      outcome: r.outcome,
      reason: r.reason,
      at: when === null ? null : formatWarsaw(when),
      log: r.log,
    },
    scheduled,
  };
}
