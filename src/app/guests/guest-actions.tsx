"use client";

import { useActionState } from "react";
import { ConfirmDelete } from "@/components/reading-desk/confirm-delete";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { DisabledDelete } from "@/components/reading-desk/read-only-note";
import { Button } from "@/components/ui/button";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { CONFIRM_FAILED } from "@/lib/confirm-outcome";
import { MESSAGE_TONE } from "@/lib/action-message";
import { guardAction } from "@/lib/guard-action";
import { settledBy, settledFailBy } from "@/lib/settle-action";
import { disableGuestAction, enableGuestAction, reinviteGuestAction, removeGuestAction } from "./actions";
import { guestMessage, removeFailureMessage } from "./messages";
import type { GuestAction } from "./guests-props";
import type { GuestFormState } from "./types";

// DESIGN-GAP 2 (guest-access): the button labels are the plan's proposal.
const ACTION = {
  reinvite: { label: "Wyślij ponownie", run: reinviteGuestAction },
  disable: { label: "Wyłącz", run: disableGuestAction },
  enable: { label: "Włącz", run: enableGuestAction },
} as const;

function RowButton({ id, action }: { id: number; action: GuestAction }) {
  const { label, run } = ACTION[action];
  // One source per row button. The button is keyed by its action and unmounts when the row re-renders, so the result is
  // settled on the action path (before the unmount), never from an effect of this component.
  const msg = useActionMessage(`guests:${action}:${id}`);
  const [, formAction, pending] = useActionState(
    guardAction(
      settledBy(msg, (prev: GuestFormState, data: FormData) => run(prev, data), guestMessage),
      settledFailBy(
        msg,
        (kind): GuestFormState => ({ tone: "error", code: kind === "skew" ? "stale" : "failed" }),
        guestMessage,
      ),
    ),
    null,
  );
  useRestoreFocus(msg, pending);
  const shown = msg.inline;
  return (
    <form action={formAction} onSubmit={msg.start} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="outline" size="sm" disabled={pending} className="min-h-11">
        {label}
      </Button>
      <div role="status" aria-live="polite" className="text-small">
        {shown?.code === "stale" && <StalePageNotice />}
        {shown && shown.code !== "stale" && <span className={MESSAGE_TONE[shown.tone]}>{shown.text}</span>}
      </div>
    </form>
  );
}

function RemoveGuest({ id, label }: { id: number; label: string }) {
  return (
    <ConfirmDelete
      name={label}
      source={`guests:remove:${id}`}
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
export function GuestActions({
  id,
  label,
  actions,
  readOnly = false,
}: {
  id: number;
  label: string;
  actions: GuestAction[];
  readOnly?: boolean;
}) {
  if (readOnly) {
    // A demo row: the same buttons, disabled, no Server Action bound (the page decided, the leaf never asks).
    return (
      <div className="ml-auto flex flex-wrap items-start justify-end gap-2">
        {actions.map((a) => (
          <Button key={a} type="button" variant="outline" size="sm" disabled className="min-h-11">
            {ACTION[a].label}
          </Button>
        ))}
        <DisabledDelete />
      </div>
    );
  }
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
