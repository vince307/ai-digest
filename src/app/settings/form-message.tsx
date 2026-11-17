import { formText } from "./copy";
import type { SettingsFormState } from "./types";

const TONE = { ok: "text-success", warning: "text-warning", error: "text-destructive" } as const;

/** The status line under a settings form: a live region, empty until an action answered. */
export function FormMessage({ state }: { state: SettingsFormState }) {
  return (
    <div role="status" aria-live="polite" className="min-h-5 text-small">
      {state && <p className={TONE[state.tone]}>{formText(state.code)}</p>}
    </div>
  );
}
