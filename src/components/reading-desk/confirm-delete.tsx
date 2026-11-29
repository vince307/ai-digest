"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertDialog } from "radix-ui";
import { useActionMessage } from "./action-message";
import { Button } from "@/components/ui/button";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { runConfirm } from "@/lib/confirm-outcome";

// The Reading Desk kit's ConfirmDelete with copy verbatim, except:
// the dialog has no `theme` prop (the theme is a class on <html>), and `note` / a thrown Error's message are DESIGN-GAPs
// (change.md DESIGN-GAP 10). Awaits the deletion; keeps the dialog open and shows the caller's sentence, or a fixed line
// when the call threw (a thrown message is never shown; a version skew shows the refresh prompt).
export function ConfirmDelete({
  name,
  source,
  onConfirm,
  note,
  eyebrow,
  afterDelete,
}: {
  name: string;
  /** The message source of this deletion (FR-018): pressing the destructive button clears the page's last message. */
  source: string;
  /** Resolves null when done, or the caller's own fixed sentence to keep the dialog open; a throw is classified here. */
  onConfirm: () => Promise<string | null>;
  note?: ReactNode;
  /** Small mono line above the title. */
  eyebrow?: string;
  /** Where the focus goes after a successful deletion (the trigger's row may be gone); read when the deletion succeeded. */
  afterDelete?: () => HTMLElement | null;
}) {
  const msg = useActionMessage(source);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [stale, setStale] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const succeeded = useRef(false);
  // A failed deletion disabled both buttons while it ran, which drops the focus to <body>: once they are enabled again
  // the focus returns to „Anuluj” (never the destructive button), so a keyboard user stays inside the dialog.
  const [refocus, setRefocus] = useState(0);
  useEffect(() => {
    if (refocus > 0) cancel.current?.focus();
  }, [refocus]);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          // A new opening starts without the previous success, so „Anuluj” returns the focus to the trigger.
          if (value) succeeded.current = false;
          setOpen(value);
          setError("");
          setStale(false);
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
          {stale && (
            <div className="mt-4">
              <StalePageNotice />
            </div>
          )}
          {error && !stale && (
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
                msg.start();
                setBusy(true);
                setError("");
                setStale(false);
                try {
                  const outcome = await runConfirm(onConfirm);
                  if (!outcome.done) {
                    setStale(outcome.skew);
                    setError(outcome.message);
                    setRefocus((n) => n + 1);
                    return;
                  }
                  succeeded.current = true;
                  // The row is gone and the focus moves to the heading: a deletion has no sentence of its own.
                  msg.settle(null);
                  if (afterDelete) {
                    // Runs even when the row has unmounted meanwhile; one retry when the target is not yet in the page.
                    requestAnimationFrame(() => {
                      const target = afterDelete();
                      if (target?.isConnected) target.focus();
                      else requestAnimationFrame(() => afterDelete()?.focus());
                    });
                  }
                  setOpen(false);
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
