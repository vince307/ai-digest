// Copied from the Reading Desk kit (designs/src/components/ui/tag-chip.tsx), unchanged.
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type TagChipProps = Omit<ComponentProps<"span">, "children"> & { children: string };
/** <TagChip>Claude Code</TagChip> — static metadata, deliberately not a focusable control. */
export function TagChip({ children, className, ...props }: TagChipProps) {
  return (
    <span
      {...props}
      data-slot="tag-chip"
      className={cn(
        "inline-flex min-h-7 max-w-full items-center rounded-md border border-border px-2 py-1 text-small [overflow-wrap:anywhere] text-text-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}
