"use client";

import { useActionState, useState } from "react";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { ReadOnlyNote } from "@/components/reading-desk/read-only-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { MESSAGE_TONE } from "@/lib/action-message";
import { guardAction } from "@/lib/guard-action";
import { settledBy, settledFailBy } from "@/lib/settle-action";
import { inviteGuestAction } from "./actions";
import { guestMessage } from "./messages";
import type { GuestFormState } from "./types";

// DESIGN-GAP 2 (guest-access): the kit has no invite form; the label, „Zaproś”, „Wysyłanie…” and the message region are
// the plan's proposal.
export function InviteForm({ readOnly = false }: { readOnly?: boolean }) {
  // Controlled like AddSourceForm: React resets an uncontrolled form after every action, which wiped a refused address.
  const [value, setValue] = useState("");
  const msg = useActionMessage("guests:invite");
  const [, formAction, pending] = useActionState(
    guardAction(
      settledBy(
        msg,
        async (prev: GuestFormState, data: FormData): Promise<GuestFormState> => {
          const next = await inviteGuestAction(prev, data);
          if (next?.code === "invited") setValue("");
          return next;
        },
        guestMessage,
      ),
      settledFailBy(
        msg,
        (kind): GuestFormState => ({ tone: "error", code: kind === "skew" ? "stale" : "failed" }),
        guestMessage,
      ),
    ),
    null,
  );
  useRestoreFocus(msg, pending);
  // FR-018: „Zaproszenie wysłane.” is the page toast; a refusal stays here until the next start.
  const shown = msg.inline;
  return (
    <form action={readOnly ? undefined : formAction} onSubmit={readOnly ? undefined : msg.start} className="grid gap-3">
      <div className="space-y-1.5">
        <label htmlFor="guest-address" className="text-small font-semibold">
          Adres gościa
        </label>
        <Input
          id="guest-address"
          name="address"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          type="text"
          inputMode="email"
          autoComplete="off"
          spellCheck={false}
          required
          disabled={readOnly}
          className="min-h-11"
        />
      </div>
      <Button type="submit" disabled={pending || readOnly} className="min-h-11 w-full">
        {pending ? "Wysyłanie…" : "Zaproś"}
      </Button>
      {readOnly && <ReadOnlyNote />}
      <div role="status" aria-live="polite" className="min-h-5 text-small">
        {shown?.code === "stale" && <StalePageNotice />}
        {shown && shown.code !== "stale" && <p className={MESSAGE_TONE[shown.tone]}>{shown.text}</p>}
      </div>
    </form>
  );
}
