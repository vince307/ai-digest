"use client";

import { useRef, useState, type ReactNode } from "react";
import { AlertDialog } from "radix-ui";
import { Button } from "@/components/ui/button";

// The Reading Desk kit's ConfirmDelete with copy verbatim, except:
// the dialog has no `theme` prop (the theme is a class on <html>), and `note` / a thrown Error's message are DESIGN-GAPs
// (change.md DESIGN-GAP 10). Awaits the deletion; keeps the dialog open and shows the error on rejection.
export function ConfirmDelete({
  name,
  onConfirm,
  note,
  eyebrow,
  afterDelete,
}: {
  name: string;
  /** Rejects to keep the dialog open; the error's message (when non-empty) replaces the kit's error line. */
  onConfirm: () => Promise<void>;
  note?: ReactNode;
  /** Small mono line above the title. */
  eyebrow?: string;
  /** Where the focus goes after a successful deletion (the trigger's row may be gone); read when the deletion succeeded. */
  afterDelete?: () => HTMLElement | null;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cancel = useRef<HTMLButtonElement>(null);
  const succeeded = useRef(false);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          // A new opening starts without the previous success, so „Anuluj” returns the focus to the trigger.
          if (value) succeeded.current = false;
          setOpen(value);
          setError("");
        }
      }}
    >
      <AlertDialog.Trigger asChild>
        <Button variant="quiet-destructive" size="sm" className="min-h-11">
          Usuń
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-background/80" />
        <AlertDialog.Content
          className="fixed inset-x-4 top-1/2 z-50 mx-auto max-w-dialog -translate-y-1/2 rounded-2xl border border-border-strong bg-popover p-7 text-popover-foreground shadow-dialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancel.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            // The row (and this component) may be gone after a deletion: the focus goes where the caller says.
            if (succeeded.current) event.preventDefault();
          }}
        >
          {eyebrow && <p className="mb-2 font-mono text-small tracking-wide text-accent uppercase">{eyebrow}</p>}
          <AlertDialog.Title className="font-display text-h2 break-all">Usunąć „{name}”?</AlertDialog.Title>
          <AlertDialog.Description className="mt-3 text-body text-text-muted">
            Tej operacji nie można cofnąć. Usuń tylko wskazany element.
          </AlertDialog.Description>
          {note && <p className="mt-3 text-small text-text-muted">{note}</p>}
          {error && (
            <p role="alert" className="mt-4 text-destructive">
              {error}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-3">
            <AlertDialog.Cancel asChild>
              <Button ref={cancel} variant="outline" disabled={busy} className="min-h-11">
                Anuluj
              </Button>
            </AlertDialog.Cancel>
            <Button
              variant="destructive"
              disabled={busy}
              className="min-h-11"
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await onConfirm();
                  succeeded.current = true;
                  if (afterDelete) {
                    // Runs even when the row has unmounted meanwhile; one retry when the target is not yet in the page.
                    requestAnimationFrame(() => {
                      const target = afterDelete();
                      if (target?.isConnected) target.focus();
                      else requestAnimationFrame(() => afterDelete()?.focus());
                    });
                  }
                  setOpen(false);
                } catch (e) {
                  setError(e instanceof Error && e.message ? e.message : "Nie udało się usunąć. Spróbuj ponownie.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Usuwanie…" : "Usuń bezpowrotnie"}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
