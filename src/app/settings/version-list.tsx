"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { restorePromptAction } from "./actions";
import { FormMessage } from "./form-message";
import type { PromptKindView, SettingsFormState, VersionView } from "./types";

// DESIGN-GAP: the kit has no version list. One row per saved version (date, origin, the active mark) with „Przywróć”;
// over unsaved edits the restore asks inline first (change.md DESIGN-GAP S-07 layout and copy).
export function VersionList({
  kind,
  versions,
  dirty,
}: {
  kind: PromptKindView;
  versions: VersionView[];
  /** The editor holds text that is not saved: a restore would replace it. */
  dirty: boolean;
}) {
  const [state, formAction, pending] = useActionState<SettingsFormState, FormData>(restorePromptAction, null);
  const [asking, setAsking] = useState<number | null>(null);

  if (versions.length === 0) {
    return <p className="text-small text-text-muted">Brak zapisanych wersji. Obowiązuje wbudowany prompt.</p>;
  }
  return (
    <div className="space-y-3">
      <ul className="divide-y" aria-label="Zapisane wersje">
        {versions.map((v) => (
          <li key={v.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
            <div className="text-small">
              <span className="font-semibold">Wersja {v.id}</span>
              <span className="text-text-muted">
                {" "}
                · {v.createdAt} ·{" "}
                {v.origin === "restore" ? `przywrócona z wersji ${v.restoredFrom ?? "?"}` : "zapisana"}
              </span>
              {v.active && <span className="ml-2 font-semibold">aktywna</span>}
            </div>
            {!v.active &&
              (asking === v.id ? (
                <form action={formAction} className="flex flex-wrap items-center gap-2">
                  <input type="hidden" name="kind" value={kind} />
                  <input type="hidden" name="versionId" value={v.id} />
                  <span className="text-small text-text-muted">Niezapisane zmiany w edytorze zostaną zastąpione.</span>
                  <Button type="submit" size="sm" disabled={pending} className="min-h-11">
                    Przywróć mimo to
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-11"
                    onClick={() => setAsking(null)}
                  >
                    Anuluj
                  </Button>
                </form>
              ) : dirty ? (
                <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => setAsking(v.id)}>
                  Przywróć
                </Button>
              ) : (
                <form action={formAction}>
                  <input type="hidden" name="kind" value={kind} />
                  <input type="hidden" name="versionId" value={v.id} />
                  <Button type="submit" size="sm" variant="outline" disabled={pending} className="min-h-11">
                    Przywróć
                  </Button>
                </form>
              ))}
          </li>
        ))}
      </ul>
      <FormMessage state={state} />
    </div>
  );
}
