"use client";
// The „Filtry” button of the Materiały panel and the fields it folds. Up to 540 px the fields start folded after
// hydration; the first server render is expanded, so the GET form works without JavaScript. From `narrow` up the
// button is hidden and the fields always show. Imports nothing from `src/core`.
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { SlidersIcon } from "@/components/reading-desk/icons";
import { cn } from "@/lib/utils";

const subscribeNoop = () => () => {};

export function FilterToggle({ controls, children }: { controls: string; children?: ReactNode }) {
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const folded = mounted && !open;
  return (
    <>
      <button
        type="button"
        aria-expanded={open || !mounted}
        aria-controls={controls}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 items-center gap-2 rounded-sm border border-input bg-background px-3 text-small text-foreground narrow:hidden"
      >
        <SlidersIcon />
        Filtry
      </button>
      <div id={controls} className={cn("w-full", folded && "max-narrow:hidden")}>
        {children}
      </div>
    </>
  );
}
