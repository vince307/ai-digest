"use client";

import { ConfirmDelete } from "@/components/reading-desk/confirm-delete";
import { CONFIRM_FAILED } from "@/lib/confirm-outcome";
import { removeDemoContactAction } from "./actions";
import { removeFailureMessage } from "./messages";

/** „Usuń” of one demo contact, by the address of its row, through the confirm dialog like a guest. */
export function RemoveDemoContact({ address }: { address: string }) {
  return (
    <ConfirmDelete
      name={address}
      source={`guests:demo-contact:${address}`}
      note="Kontakt zniknie z listy, a jego sesja demo wygaśnie od razu. Może wejść ponownie, prosząc o nowy link."
      eyebrow="Usuwanie kontaktu demo"
      afterDelete={() => document.getElementById("demo-contacts-heading")}
      onConfirm={async () => {
        const data = new FormData();
        data.set("address", address);
        const state = await removeDemoContactAction(null, data);
        if (state?.tone === "ok") return null;
        return removeFailureMessage(state, CONFIRM_FAILED);
      }}
    />
  );
}
