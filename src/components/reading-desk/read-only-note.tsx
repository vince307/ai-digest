import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// DESIGN-GAP 4 (demo-account): the kit's `.callout` (warning left border, raised surface, small muted text) carries the PRD
// copy; the treatment of a caption under a disabled control is the plan's proposal.
export const READ_ONLY_COPY = "W demo tylko podgląd";

/** The caption under a control that a demo visitor sees but cannot use. A server component: the page decides, never a client context. */
export function ReadOnlyNote({ className }: { className?: string }) {
  return (
    <p
      data-read-only-note
      className={cn("border-l-2 border-warning bg-surface-raised px-4 py-2.5 text-small text-text-muted", className)}
    >
      {READ_ONLY_COPY}
    </p>
  );
}

/** The inert twin of „Usuń” (`ConfirmDelete`): same look, disabled, no dialog and no Server Action bound. */
export function DisabledDelete() {
  return (
    <Button type="button" variant="quiet-destructive" size="sm" disabled className="min-h-11">
      Usuń
    </Button>
  );
}
