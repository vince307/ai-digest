// Copied from the Reading Desk kit; the lucide icons are the inline
// copies of `reading-desk/icons.tsx` (the portal has no `lucide-react`).
import type { ComponentProps } from "react";
import { AlignLeftIcon, MinusIcon, PlayIcon } from "@/components/reading-desk/icons";
import { cn } from "@/lib/utils";

export const VERDICT_LABELS = { watch: "Warto obejrzeć", skim: "Przejrzeć", skip: "Pomiń" } as const;

const verdicts = {
  watch: {
    label: VERDICT_LABELS.watch,
    Icon: PlayIcon,
    style: "border-watch-foreground/50 bg-watch-background text-watch-foreground",
  },
  skim: {
    label: VERDICT_LABELS.skim,
    Icon: AlignLeftIcon,
    style: "border-border-strong bg-skim-background text-skim-foreground",
  },
  skip: {
    label: VERDICT_LABELS.skip,
    Icon: MinusIcon,
    style: "border-transparent bg-skip-background text-skip-foreground",
  },
} as const;
export type Verdict = keyof typeof verdicts;
export type VerdictBadgeProps = Omit<ComponentProps<"span">, "children"> & { verdict: Verdict };

/** <VerdictBadge verdict="watch" /> — static status; use a separate button for filtering. */
export function VerdictBadge({ verdict, className, ...props }: VerdictBadgeProps) {
  const { label, Icon, style } = verdicts[verdict];
  return (
    <span
      {...props}
      data-slot="verdict-badge"
      data-verdict={verdict}
      className={cn(
        "inline-flex min-h-7 shrink-0 items-center gap-2 rounded-sm border px-2 py-1 text-small font-medium whitespace-nowrap",
        style,
        className,
      )}
    >
      <Icon strokeWidth={1.5} />
      <span lang="pl">{label}</span>
    </span>
  );
}
