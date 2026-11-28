"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { guardAction } from "@/lib/guard-action";
import { inviteGuestAction } from "./actions";
import { guestMessage } from "./messages";
import type { GuestFormState } from "./types";

const TONE = { ok: "text-success", warning: "text-warning", error: "text-destructive" } as const;

// DESIGN-GAP 2 (guest-access): the kit has no invite form; the label, „Zaproś”, „Wysyłanie…” and the message region are
// the plan's proposal.
export function InviteForm() {
  const [state, formAction, pending] = useActionState(
    guardAction(
      async (prev: GuestFormState, data: FormData): Promise<GuestFormState> => {
        const next = await inviteGuestAction(prev, data);
        if (next?.code === "invited")
          (document.getElementById("guest-address") as HTMLInputElement | null)?.form?.reset();
        return next;
      },
      (kind): GuestFormState => ({ tone: "error", code: kind === "skew" ? "stale" : "failed" }),
    ),
    null,
  );
  return (
    <form action={formAction} className="grid gap-3">
      <div className="space-y-1.5">
        <label htmlFor="guest-address" className="text-small font-semibold">
          Adres gościa
        </label>
        <Input
          id="guest-address"
          name="address"
          type="email"
          autoComplete="off"
          spellCheck={false}
          required
          className="min-h-11"
        />
      </div>
      <Button type="submit" disabled={pending} className="min-h-11 w-full">
        {pending ? "Wysyłanie…" : "Zaproś"}
      </Button>
      <div role="status" aria-live="polite" className="min-h-5 text-small">
        {state?.code === "stale" && <StalePageNotice />}
        {state && state.code !== "stale" && <p className={TONE[state.tone]}>{guestMessage(state)}</p>}
      </div>
    </form>
  );
}
