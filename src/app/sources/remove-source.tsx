"use client";

import { ConfirmDelete } from "@/components/reading-desk/confirm-delete";
import { CONFIRM_FAILED } from "@/lib/confirm-outcome";
import { removeSourceAction } from "./actions";
import { confirmFailureMessage, messageLines } from "./messages";

// DESIGN-GAP: the note about items already collected is chosen here (change.md DESIGN-GAP 10).
const NOTE =
  "Materiały z tego źródła, które już zebrano, nadal trafią do najbliższego digestu. Dotychczasowe materiały pozostają w archiwum.";

/** „Usuń” with the kit's confirm dialog; a refusal keeps the dialog open with its sentence; a throw is classified by `ConfirmDelete` itself. */
export function RemoveSource({ source, label }: { source: string; label: string }) {
  return (
    <ConfirmDelete
      name={label}
      source="sources:remove"
      note={NOTE}
      eyebrow="Usuwanie źródła"
      afterDelete={() => document.getElementById("sources-heading")}
      onConfirm={async () => {
        const data = new FormData();
        data.set("input", source);
        const state = await removeSourceAction(null, data);
        if (state?.tone === "ok") return null;
        // `unavailable` has its own sentence; `failed` and a null state keep the kit's error line.
        if (!state || state.code === "failed" || state.code === "unavailable")
          return confirmFailureMessage(state, CONFIRM_FAILED);
        return messageLines(state)[0] ?? CONFIRM_FAILED;
      }}
    />
  );
}
