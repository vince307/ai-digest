import { StatTile } from "@/components/reading-desk/primitives";
import { demoCounts, type DemoCountsView } from "../../core/demo/operations";
import { portalLog, type LogDeps } from "../../core/portal/log";
import type { Role } from "../../core/portal/roles";

/** What the tile needs: the count of new contacts, or „—” while the store cannot be read. */
export type DemoTileProps = { state: "ok"; new7d: number } | { state: "busy" | "unavailable" };

/** Owner only: the page builds it from `demoCounts` and passes it for the owner alone (a demo visitor never gets one). */
export function demoTileProps(counts: DemoCountsView): DemoTileProps {
  if (counts.state === "busy" || counts.state === "unavailable") return { state: counts.state };
  return { state: "ok", new7d: counts.state === "absent" ? 0 : counts.new7d };
}

/** The page's one call: the owner's tile props, null for every other role (the store is not even read for them). */
export function demoTileFor(
  env: Record<string, string | undefined>,
  role: Role,
  now: Date,
  log?: LogDeps,
): DemoTileProps | null {
  if (role !== "owner") return null;
  const counts = demoCounts(env, { now: () => now });
  // OB-436: the „Silnik pracuje” / „Niedostępne” states leave one fixed-word line (pattern `subscribersView`).
  if (counts.state === "busy" || counts.state === "unavailable") portalLog(`demo_db=${counts.state}`, {}, log);
  return demoTileProps(counts);
}

// DESIGN-GAP 12 (demo-account): the kit has no demo tile; one framed `StatTile` „Demo: nowych w 7 dni” in its own row
// directly under the metric strip is the plan's proposal (pending the owner's accept-or-replace).
export function DemoTile({ tile }: { tile: DemoTileProps }) {
  return (
    <div data-demo-tile className="mt-4">
      {tile.state === "ok" ? (
        <StatTile label="Demo: nowych w 7 dni" value={tile.new7d} />
      ) : (
        <StatTile
          label="Demo: nowych w 7 dni"
          value="—"
          detail={tile.state === "busy" ? "Silnik pracuje" : "Niedostępne"}
          muted
        />
      )}
    </div>
  );
}
