"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { callGuarded } from "@/lib/guard-action";
import { createThreadAction, renameThreadAction, setPinnedAction } from "./actions";
import type { SelectedThreadView, ThreadSummaryView } from "./types";

// DESIGN-GAP 7: the thread controls' wording beyond SCREENS.md („Nowy wątek”, rename, pin/unpin) is the run's proposal.
const ERRORS = {
  invalid_title: "Tytuł musi mieć od 1 do 80 znaków.",
  not_found: "Nie znaleziono wątku.",
  invalid: "Nie znaleziono wątku.",
  unavailable: "Rozmowa niedostępna: portal nie ma dostępu do subskrypcji.",
} as const;
// DESIGN-GAP: the transport failure of a thread control (the action threw) has no kit wording; chosen here (row 3.6).
const TRANSPORT_FAILED = "Nie udało się zapisać zmiany. Spróbuj ponownie.";

export function ThreadPicker({
  itemId,
  threads,
  selected,
  announce,
  busy = false,
  canCreate = true,
}: {
  itemId: string;
  threads: ThreadSummaryView[];
  selected: SelectedThreadView | null;
  announce: (message: string) => void;
  /** A reply is streaming: switching or creating threads waits for Stop or the end. */
  busy?: boolean;
  /** False while chat is disabled: a new thread would create `chat.db` before the server can back it up. */
  canCreate?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState("");
  // FR-018: a failed rename, pin or create stays here (inline) until the next thread action starts.
  const msg = useActionMessage("chat:thread");
  const error = msg.inline?.text ?? null;
  // Follow-up `2026-11-23-portal-client-errors` #11: the pressed button is disabled while pending; give its focus back.
  useRestoreFocus(msg, pending);
  const [stale, setStale] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  // „Zmień nazwę” opens the field and puts the cursor in it, so a keyboard user can type at once.
  useEffect(() => {
    if (renaming) titleRef.current?.focus();
  }, [renaming]);

  function run(task: () => Promise<{ ok: boolean; threadId?: number; reason?: keyof typeof ERRORS }>, done?: string) {
    msg.start();
    startTransition(async () => {
      const guarded = await callGuarded(task);
      if (!guarded.ok) {
        setStale(guarded.kind === "skew");
        msg.settle({ tone: "error", text: TRANSPORT_FAILED });
        announce(guarded.kind === "skew" ? "Portal został zaktualizowany. Odśwież stronę." : TRANSPORT_FAILED);
        return;
      }
      const result = guarded.value;
      setStale(false);
      if (!result.ok) {
        const text = ERRORS[result.reason ?? "not_found"];
        msg.settle({ tone: "error", text });
        announce(text);
        return;
      }
      if (done) announce(done);
      setRenaming(false);
      if (result.threadId !== undefined && result.threadId !== selected?.id) {
        router.push(`/items/${itemId}?thread=${result.threadId}`);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-3">
      <details className="rounded-md border px-3 py-2" open={threads.length > 0 && selected === null}>
        <summary className="min-h-11 cursor-pointer py-3 text-small font-semibold">
          Wątki tego materiału ({threads.length})
        </summary>
        {threads.length > 0 ? (
          <ul className="pb-2">
            {threads.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/items/${itemId}?thread=${t.id}`}
                  aria-current={t.id === selected?.id ? "true" : undefined}
                  aria-disabled={busy ? "true" : undefined}
                  onClick={busy ? (e) => e.preventDefault() : undefined}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-md px-2 text-small hover:bg-surface-raised aria-[current=true]:font-semibold"
                >
                  <span className="min-w-0 wrap-anywhere">{t.title}</span>
                  {t.pinned && <span className="shrink-0 text-text-muted">Przypięty</span>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pb-2 text-small text-text-muted">Brak zapisanych wątków.</p>
        )}
      </details>

      {renaming && selected ? (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => renameThreadAction(itemId, selected.id, title), "Zmieniono tytuł wątku.");
          }}
        >
          <label className="sr-only" htmlFor="thread-title">
            Tytuł wątku
          </label>
          <Input
            id="thread-title"
            ref={titleRef}
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-11 flex-1"
          />
          <Button type="submit" disabled={pending || busy} className="min-h-11">
            Zapisz
          </Button>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => setRenaming(false)}>
            Anuluj
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={pending || busy || !canCreate}
            className="min-h-11"
            onClick={() => run(() => createThreadAction(itemId), "Utworzono nowy wątek.")}
          >
            Nowy wątek
          </Button>
          {selected && (
            <>
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                onClick={() => {
                  setTitle(selected.title);
                  setRenaming(true);
                }}
              >
                Zmień nazwę
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={pending || busy}
                className="min-h-11"
                onClick={() =>
                  run(
                    () => setPinnedAction(itemId, selected.id, !selected.pinned),
                    selected.pinned ? "Odpięto wątek." : "Przypięto wątek.",
                  )
                }
              >
                {selected.pinned ? "Odepnij" : "Przypnij"}
              </Button>
            </>
          )}
        </div>
      )}
      {stale && <StalePageNotice />}
      {error && !stale && <p className="text-small text-destructive">{error}</p>}
    </div>
  );
}
