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

/**
 * The wire for a demo visitor (FR-031): the same view with the run's log removed (a log can name paths and addresses) and
 * the run id kept only as the opaque text it is. Built field by field; the demo leaf starts no poll, so nothing refills it.
 */
export function toDemoWire(s: ManualStatus): WireStatus {
  const wire = toWire(s);
  if (wire.latest === null) return wire;
  const { id, kind, outcome, reason, at } = wire.latest;
  return { installed: wire.installed, latest: { id, kind, outcome, reason, at, log: null }, scheduled: wire.scheduled };
}
