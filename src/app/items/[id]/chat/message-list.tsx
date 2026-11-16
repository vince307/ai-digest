import { Button } from "@/components/ui/button";
import type { AnswerView, TurnView } from "./types";

// DESIGN-GAP 5: SCREENS.md names the states but not their wording; the sentences below are the run's proposal.
function statusLine(status: AnswerView["status"]): string | null {
  switch (status) {
    case "stopped":
      return "Zatrzymano. Zachowano częściową odpowiedź.";
    case "interrupted":
      return "Połączenie przerwane. Zachowano otrzymany tekst.";
    case "error":
      return "Nie udało się dokończyć odpowiedzi.";
    case "paused":
      return "Rozmowa wstrzymana. Zachowano otrzymany tekst.";
    case "streaming":
      return "Generowanie odpowiedzi…";
    default:
      return null;
  }
}

function Answer({ answer }: { answer: AnswerView }) {
  const line = statusLine(answer.status);
  return (
    <div className="space-y-1">
      {answer.content && <p className="wrap-anywhere whitespace-pre-wrap">{answer.content}</p>}
      {line && <p className="text-small text-text-muted">{line}</p>}
    </div>
  );
}

/** The saved history of one thread: plain text only (answers are never rendered as Markdown). */
export function MessageList({
  turns,
  onRegenerate,
}: {
  turns: TurnView[];
  /** Offered on the last answer only; absent while a turn runs or the chat is not available. */
  onRegenerate?: (turnId: number) => void;
}) {
  return (
    <ol className="space-y-6" aria-label="Historia wątku">
      {turns.map((turn, index) => {
        const current = turn.answers.at(-1);
        const earlier = turn.answers.slice(0, -1);
        return (
          <li key={turn.id} className="space-y-3">
            <div>
              <p className="text-small font-semibold text-text-muted">Ty</p>
              <p className="wrap-anywhere whitespace-pre-wrap">{turn.question}</p>
            </div>
            {current && (
              <div>
                <p className="text-small font-semibold text-text-muted">Claude</p>
                <Answer answer={current} />
                {/* DESIGN-GAP 9: SCREENS.md says “Regenerate”; „Wygeneruj ponownie” is the run's wording. */}
                {onRegenerate && index === turns.length - 1 && current.status !== "streaming" && (
                  <Button type="button" variant="ghost" className="min-h-11" onClick={() => onRegenerate(turn.id)}>
                    Wygeneruj ponownie
                  </Button>
                )}
              </div>
            )}
            {earlier.length > 0 && (
              // DESIGN-GAP 6: earlier answers of a regeneration sit under a disclosure, not a version switcher.
              <details className="rounded-md border px-3 py-2">
                <summary className="flex min-h-11 cursor-pointer items-center text-small text-text-muted">
                  Poprzednie wersje ({earlier.length})
                </summary>
                <div className="space-y-4 pb-2">
                  {earlier.map((a) => (
                    <Answer key={a.id} answer={a} />
                  ))}
                </div>
              </details>
            )}
          </li>
        );
      })}
    </ol>
  );
}
