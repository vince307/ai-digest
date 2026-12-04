"use client";

import { useState } from "react";
import { ConfirmDelete } from "@/components/reading-desk/confirm-delete";
import { DisabledDelete, ReadOnlyNote } from "@/components/reading-desk/read-only-note";
import { Input } from "@/components/ui/input";
import { CONFIRM_FAILED } from "@/lib/confirm-outcome";
import { removeSubscriberAction } from "./actions";
import { SUBSCRIBERS_NOTE, subscriberText } from "./copy";

// DESIGN-GAP 4 (newsletter-signup): the field, the dialog note and the result sentences are this run's proposal. The typed
// address is shown only back to the owner (the dialog name) and never leaves in a log line. `ConfirmDelete` starts the
// message rule on the destructive press and keeps the dialog open with the refusal sentence.
export function RemoveSubscriber({ readOnly = false }: { readOnly?: boolean }) {
  const [address, setAddress] = useState("");
  return (
    <div className="space-y-1">
      <label htmlFor="subscriber-address" className="text-small font-semibold">
        Adres do usunięcia
      </label>
      <div className="flex flex-col gap-3 narrow:flex-row narrow:items-center">
        <Input
          id="subscriber-address"
          name="address"
          type="email"
          autoComplete="off"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          disabled={readOnly}
          className="min-h-11"
        />
        {readOnly ? (
          <DisabledDelete />
        ) : (
          <ConfirmDelete
            name={address.trim() || "adres"}
            source="settings:subscribers"
            note={SUBSCRIBERS_NOTE}
            eyebrow="Usuwanie subskrybenta"
            afterDelete={() => document.getElementById("subscribers-heading")}
            onConfirm={async () => {
              const data = new FormData();
              data.set("address", address);
              const state = await removeSubscriberAction(null, data);
              if (state?.tone === "ok") {
                setAddress("");
                return null;
              }
              return state ? subscriberText(state.code) : CONFIRM_FAILED;
            }}
          />
        )}
      </div>
      {readOnly && <ReadOnlyNote />}
    </div>
  );
}
