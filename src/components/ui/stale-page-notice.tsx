"use client";

import { Button } from "@/components/ui/button";

/**
 * Shown in place of a form's status line (or inside a dialog) when a Server Action is no longer known to the server:
 * the portal was deployed after this page loaded. The form and its draft stay mounted; „Odśwież” reloads the page.
 * DESIGN-GAP: the kit has no such prompt; the sentence and the button label are chosen here (change.md, row 3.6).
 */
export function StalePageNotice() {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 text-small text-warning">
      <p>Portal został zaktualizowany. Odśwież stronę, żeby kontynuować.</p>
      <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => window.location.reload()}>
        Odśwież
      </Button>
    </div>
  );
}
