import { Card } from "@/components/reading-desk/primitives";
import { ReadOnlyNote } from "@/components/reading-desk/read-only-note";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { TagChip } from "@/components/ui/tag-chip";

// DESIGN-GAP 7 (demo-account): the kit's detail template draws a chat panel with a tag, one question, one answer and a
// callout. The question and the answer are generic (not about the viewed item) and are fixed words here: nothing of
// this panel comes from `chat.db` or from the item. Disabled composer and „Podsumuj i wyślij”, no Server Action.
export const EXAMPLE_QUESTION = "Co z tego materiału warto zapamiętać?";
export const EXAMPLE_ANSWER =
  "W swojej instancji zadasz pytanie o dowolny materiał, a model odpowie na podstawie jego transkryptu i streszczenia. Tutaj widzisz tylko, jak wygląda rozmowa.";
export const EXAMPLE_CALLOUT = "To podgląd wizualny rozmowy. Nie wysyła wiadomości do modelu.";

/** The inactive twin of the chat pane for a demo visitor; a server component, so no client code decides or sends anything. */
export function ExampleChat() {
  return (
    <Card
      title="Rozmowa o materiale"
      id="chat"
      focusableHeading
      aside={<TagChip>PRZYKŁAD</TagChip>}
      className="space-y-4"
    >
      <div className="space-y-3" data-example-chat>
        <div className="max-w-reading rounded-md bg-watch-background px-4 py-3">
          <p className="text-small font-semibold text-text-muted">Ty</p>
          <p>{EXAMPLE_QUESTION}</p>
        </div>
        <div>
          <p className="font-mono text-mono font-semibold text-accent">Claude</p>
          <p className="max-w-reading">{EXAMPLE_ANSWER}</p>
        </div>
      </div>
      <p className="border-l-2 border-warning bg-surface-raised px-4 py-3 text-small text-text-muted">
        {EXAMPLE_CALLOUT}
      </p>
      <div className="space-y-3">
        <label htmlFor="example-chat-composer" className="text-small font-semibold">
          Twoje pytanie
        </label>
        <Textarea id="example-chat-composer" disabled rows={3} />
        <div className="flex flex-wrap gap-3">
          <Button type="button" disabled className="min-h-11">
            Wyślij
          </Button>
          <Button type="button" variant="outline" disabled className="min-h-11">
            Podsumuj i wyślij
          </Button>
        </div>
        <ReadOnlyNote />
      </div>
    </Card>
  );
}
