import { EmptyState } from "@/components/reading-desk/primitives";

/**
 * The two states in which the engine's data cannot be shown.
 * DESIGN-GAP: the kit has no busy or unavailable view; both texts are chosen here (change.md DESIGN-GAP 5).
 */
export function EngineState({ kind }: { kind: "busy" | "unavailable" }) {
  return kind === "busy" ? (
    <EmptyState
      title="Silnik właśnie pracuje"
      description="Stan pokaże się po zakończeniu przebiegu. Odśwież stronę za chwilę."
    />
  ) : (
    <EmptyState
      title="Stan jest niedostępny"
      description="Nie udało się odczytać danych silnika. Przebiegi z harmonogramu działają bez zmian."
    />
  );
}
