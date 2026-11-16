"use client";

import { useRef, useState, type ReactNode } from "react";
import { AlertDialog } from "radix-ui";
import { Button } from "@/components/ui/button";

// The Reading Desk kit's ConfirmDelete (designs/src/components/reading-desk/primitives.tsx) with copy verbatim, except:
// the dialog has no `theme` prop (the theme is a class on <html>), and `note` / a thrown Error's message are DESIGN-GAPs
// (change.md DESIGN-GAP 10). Awaits the deletion; keeps the dialog open and shows the error on rejection.
export function ConfirmDelete({
  name,
  onConfirm,
  note,
}: {
  name: string;
  /** Rejects to keep the dialog open; the error's message (when non-empty) replaces the kit's error line. */
  onConfirm: () => Promise<void>;
  note?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cancel = useRef<HTMLButtonElement>(null);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          setOpen(value);
          setError("");
        }
      }}
    >
      <AlertDialog.Trigger asChild>
        <Button variant="destructive" size="sm" className="min-h-11">
          Usuń
        </Button>
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-background/80" />
        <AlertDialog.Content
          className="fixed top-1/2 left-1/2 z-50 w-11/12 max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border-strong bg-popover p-6 text-popover-foreground"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            cancel.current?.focus();
          }}
        >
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
