"use client";

import { ConfirmDelete } from "@/components/reading-desk/confirm-delete";
import { removeSourceAction } from "./actions";
import { messageLines } from "./messages";

// DESIGN-GAP: the note about items already collected is chosen here (change.md DESIGN-GAP 10).
const NOTE =
  "Materiały z tego źródła, które już zebrano, nadal trafią do najbliższego digestu. Dotychczasowe materiały pozostają w archiwum.";

/** „Usuń” with the kit's confirm dialog; a refusal keeps the dialog open with its sentence, a failure shows the kit's line. */
export function RemoveSource({ source, label }: { source: string; label: string }) {
  return (
    <ConfirmDelete
      name={label}
      note={NOTE}
      eyebrow="Usuwanie źródła"
      afterDelete={() => document.getElementById("sources-heading")}
      onConfirm={async () => {
        const data = new FormData();
        data.set("input", source);
        const state = await removeSourceAction(null, data);
        if (state?.tone === "ok") return;
        // `failed` and `unavailable` keep the kit's own error line.
        if (!state || state.code === "failed" || state.code === "unavailable") throw new Error("");
        throw new Error(messageLines(state)[0]);
      }}
    />
  );
}
