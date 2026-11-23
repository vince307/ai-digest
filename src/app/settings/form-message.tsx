import type { ComponentProps, ReactNode } from "react";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { formText } from "./copy";

const TONE = { ok: "text-success", warning: "text-warning", error: "text-destructive" } as const;

/**
 * The status line under a settings form: a live region, empty until an action answered; code `stale` is the refresh prompt. `text` replaces the default
 * sentence of the code (the recipients card names the refused addresses); other props reach the live region.
 */
export function FormMessage({
  state,
  text,
  ...rest
}: { state: { tone: "ok" | "warning" | "error"; code: string } | null; text?: string } & Omit<
  ComponentProps<"div">,
  "role" | "children"
>) {
  // A stale action (the portal was deployed under this page) shows the refresh prompt; the form and its draft stay.
  if (state?.code === "stale") return <StalePageNotice />;
  return (
    <div role="status" aria-live="polite" className="min-h-5 text-small" {...rest}>
      {state && <p className={TONE[state.tone]}>{text ?? formText(state.code)}</p>}
    </div>
  );
}

/**
 * The footer of a settings form: the note and the status line on the left, the buttons on the right; stacked with
 * full-width buttons below the `narrow` breakpoint. The note carries no role (one live region per card).
 */
export function FormFooter({ note, message, children }: { note?: string; message: ReactNode; children: ReactNode }) {
  return (
    <div className="mt-6 flex items-center justify-between gap-4 border-t pt-5 max-narrow:flex-col max-narrow:items-stretch">
      <div className="min-w-0 space-y-1">
        {note && <p className="text-small text-text-muted">{note}</p>}
        {message}
      </div>
      <div className="flex gap-3 max-narrow:flex-col max-narrow:*:w-full">{children}</div>
    </div>
  );
}
