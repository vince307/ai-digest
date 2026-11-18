import type { ComponentProps } from "react";
import { formText } from "./copy";
import type { SettingsFormState } from "./types";

const TONE = { ok: "text-success", warning: "text-warning", error: "text-destructive" } as const;

/**
 * The status line under a settings form: a live region, empty until an action answered. `text` replaces the default
 * sentence of the code (the recipients card names the refused addresses); other props reach the live region.
 */
export function FormMessage({
  state,
  text,
  ...rest
}: { state: SettingsFormState; text?: string } & Omit<ComponentProps<"div">, "role" | "children">) {
  return (
    <div role="status" aria-live="polite" className="min-h-5 text-small" {...rest}>
      {state && <p className={TONE[state.tone]}>{text ?? formText(state.code)}</p>}
    </div>
  );
}
