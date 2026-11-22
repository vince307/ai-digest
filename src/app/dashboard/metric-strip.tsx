import type { ReactNode } from "react";

/** Four metrics in one bordered strip: 2x2 below `nav:`, one row from it; the cells are divided by 1 px of the border colour showing between them. */
export function MetricStrip({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-border nav:grid-cols-4">
      {children}
    </div>
  );
}
