import Link from "next/link";
import { SparklesIcon } from "@/components/reading-desk/icons";
import { itemsHref } from "../items/query-links";
import { WATCH_EMPTY, watchHeadline } from "./watch-copy";

/**
 * The one gradient highlight of the overview. A `p`, not a heading, so the page's heading set stays as it was.
 * DESIGN-GAP: the package shows only a non-empty block; the 0-watch line is ours (`watch-copy.ts`).
 */
export function WatchFeature({ watch }: { watch: number }) {
  if (watch <= 0) return <p className="rounded-md border bg-surface px-5 py-4 text-text-muted">{WATCH_EMPTY}</p>;
  return (
    <div className="signal-feature flex flex-col gap-4 rounded-2xl border border-border-strong p-5 narrow:flex-row narrow:items-center narrow:justify-between">
      <div className="flex min-w-0 items-start gap-4">
        <SparklesIcon className="mt-1 size-7 shrink-0 text-accent" />
        <div className="min-w-0">
          <p className="font-display text-h2 font-semibold">{watchHeadline(watch)}</p>
          <p className="mt-1 text-small text-text-muted">
            Przejdź od nowości do czegoś, co możesz wykorzystać w pracy.
          </p>
        </div>
      </div>
      <Link
        href={itemsHref({ verdict: "watch", week: "none" })}
        className="signal-primary inline-flex h-10 shrink-0 items-center justify-center rounded-sm px-4 text-small font-medium transition-colors duration-120 outline-none hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-ring focus-visible:outline-solid"
      >
        Zobacz wybór →
      </Link>
    </div>
  );
}
