"use client";

import { useActionState } from "react";
import { ConfirmDelete } from "@/components/reading-desk/confirm-delete";
import { Button } from "@/components/ui/button";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { CONFIRM_FAILED } from "@/lib/confirm-outcome";
import { guardAction } from "@/lib/guard-action";
import { disableGuestAction, enableGuestAction, reinviteGuestAction, removeGuestAction } from "./actions";
import { guestMessage, removeFailureMessage } from "./messages";
import type { GuestAction } from "./guests-props";
import type { GuestFormState } from "./types";

const TONE = { ok: "text-success", warning: "text-warning", error: "text-destructive" } as const;

// DESIGN-GAP 2 (guest-access): the button labels are the plan's proposal.
const ACTION = {
  reinvite: { label: "Wyślij ponownie", run: reinviteGuestAction },
  disable: { label: "Wyłącz", run: disableGuestAction },
  enable: { label: "Włącz", run: enableGuestAction },
} as const;

function RowButton({ id, action }: { id: number; action: GuestAction }) {
  const { label, run } = ACTION[action];
  const [state, formAction, pending] = useActionState(
    guardAction(
      (prev: GuestFormState, data: FormData) => run(prev, data),
      (kind): GuestFormState => ({ tone: "error", code: kind === "skew" ? "stale" : "failed" }),
    ),
    null,
  );
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" size="sm" disabled={pending} className="min-h-11">
        {label}
      </Button>
      <div role="status" aria-live="polite" className="text-small">
        {state?.code === "stale" && <StalePageNotice />}
        {state && state.code !== "stale" && <span className={TONE[state.tone]}>{guestMessage(state)}</span>}
      </div>
    </form>
  );
}

function RemoveGuest({ id, label }: { id: number; label: string }) {
  return (
    <ConfirmDelete
      name={label}
      note="Gość straci dostęp od razu. Zaproszenie będzie można wysłać ponownie, dodając adres od nowa."
      eyebrow="Usuwanie gościa"
      afterDelete={() => document.getElementById("guests-heading")}
      onConfirm={async () => {
        const data = new FormData();
        data.set("id", String(id));
        const state = await removeGuestAction(null, data);
        if (state?.tone === "ok") return null;
        return removeFailureMessage(state, CONFIRM_FAILED);
      }}
    />
  );
}

/** The per-state actions of one row; „Usuń” goes through the confirm dialog like a source. */
export function GuestActions({ id, label, actions }: { id: number; label: string; actions: GuestAction[] }) {
  return (
    // ml-auto keeps the actions on the right when a long status line wraps them under the address (visual gate).
    <div className="ml-auto flex flex-wrap items-start justify-end gap-2">
      {actions.map((a) => (
        <RowButton key={a} id={id} action={a} />
      ))}
      <RemoveGuest id={id} label={label} />
    </div>
  );
}
