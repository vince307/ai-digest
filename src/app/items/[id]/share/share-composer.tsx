"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, FilterSelect } from "@/components/reading-desk/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { copyForSlack } from "@/lib/copy-for-slack";
import { withSource } from "@/lib/share-text";
import { stateBlock } from "../chat/availability-copy";
import { previewAction, saveDraftAction, sendAction } from "./actions";
import type { ShareComposerProps } from "./types";
import { useShareStream, type ShareEnd } from "./use-share-stream";

// DESIGN-GAP 14: the board has no share view, so every layout value here (the 3/4 subject and 1/4 language columns, the 50/50 split from
// 1280 px, editor and preview heights) is the run's proposal; SCREENS.md fixes only the order and the 50/50 split.
// DESIGN-GAP 15: SCREENS.md has no wording for the states below; the sentences are the run's proposal (change.md lists them).

const PREVIEW_DELAY_MS = 300;
const AUTOSAVE_DELAY_MS = 1000;
/** The preview is a mail body in a light canvas, whatever the portal theme (the mail has its own light styling). */
const PREVIEW_HEAD =
  "<!doctype html><meta charset=utf-8><style>html{color-scheme:light;background:Canvas;color:CanvasText}</style>";

const REFUSAL_TEXT: Record<string, string> = {
  run_active: "Notatka wstrzymana: biegnie przebieg z harmonogramu.",
  window: "Notatka wstrzymana przed zaplanowanym przebiegiem.",
  paused: "Notatka wstrzymana: limit subskrypcji.",
  budget: "Dzisiejszy limit rozmów wykorzystany.",
  busy: "Trwa inna odpowiedź modelu. Spróbuj za chwilę.",
  disabled: "Notatka niedostępna: portal nie ma dostępu do subskrypcji.",
};

function endText(end: ShareEnd, reason: string | null): string {
  if (end === "done") return "Szkic gotowy.";
  if (end === "stopped") return "Generowanie zatrzymane. Zachowano otrzymany tekst.";
  if (end === "interrupted") return "Połączenie przerwane. Zachowano otrzymany tekst.";
  return (reason && REFUSAL_TEXT[reason]) || "Nie udało się przygotować notatki.";
}

function sendProblem(r: Awaited<ReturnType<typeof sendAction>>): string | null {
  switch (r.status) {
    case "sent":
    case "partial":
    case "uncertain":
      return null;
    case "invalid":
      if (r.field === "subject") return "Temat jest pusty albo za długi.";
      if (r.field === "markdown") return "Treść jest pusta albo za długa.";
      if (r.reason === "empty") return "Podaj co najmniej jeden adres odbiorcy.";
      if (r.reason === "too_many") return "Za dużo odbiorców w jednej wiadomości.";
      return r.invalid && r.invalid.length > 0
        ? `Niepoprawne adresy: ${r.invalid.join(", ")}.`
        : "Adresy odbiorców są niepoprawne.";
    case "cap":
      return "Dzienny limit wysyłek wykorzystany. Spróbuj jutro albo skopiuj treść.";
    case "smtp_unconfigured":
      return `Wysyłka niedostępna: brakuje konfiguracji SMTP (${r.names.join(", ")}).`;
    case "failed":
    case "unavailable": // Phase 5 gives it its own copy
      return "Nie udało się wysłać wiadomości. Szkic i adresy zachowano.";
    case "busy":
      return "Wysyłka tej notatki już trwa.";
    case "closed":
      return "Ta notatka została już wysłana. Wygeneruj nową, aby wysłać kolejną.";
    case "not_found":
      return "Nie znaleziono notatki.";
  }
}

/** The share page body; remounted (key) whenever a new share row arrives, so the editor always starts from the stored row. */
export function ShareComposer(props: ShareComposerProps) {
  return <Composer key={props.share?.id ?? "new"} {...props} />;
}

function Composer({
  itemId,
  threadId,
  source,
  share,
  canGenerate,
  availability,
  recent,
  smtpMissing,
}: ShareComposerProps) {
  const router = useRouter();
  const [subject, setSubject] = useState(share?.subject ?? "");
  const [markdown, setMarkdown] = useState(share?.markdown ?? "");
  const [recipients, setRecipients] = useState(share?.recipientsText ?? "");
  const [language, setLanguage] = useState<"en" | "pl">(share?.language ?? "en");
  const [dirty, setDirty] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [status, setStatus] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [uncertain, setUncertain] = useState(share?.status === "uncertain");
  const [sentNow, setSentNow] = useState(false);
  const previewSeq = useRef(0);
  const startedRef = useRef(false);

  const onEnd = useCallback(
    (end: ShareEnd, reason: string | null, hasRow: boolean) => {
      setStatus(endText(end, reason));
      // A row exists once the route sent `meta`: the page is read again and the editor remounts on the stored row.
      if (hasRow) router.refresh();
    },
    [router],
  );
  const { live, start, stop } = useShareStream({ itemId, onEnd });
  const generating = live?.phase === "streaming";
  const sent = share?.status === "sent" || sentNow;
  const locked = sent || share?.status === "sending" || sending;
  const edited = dirty || (share?.edited ?? false);
  const hasDraft = share !== null && share.status !== "generating" && share.status !== "generation_failed";
  const failedEnd = !generating && live !== null && live.phase !== "done" && live.phase !== "streaming";
  const refusal = stateBlock(availability);

  // With no share for the thread, opening the page starts one generation (the plan's „jednym przyciskiem”).
  useEffect(() => {
    if (share === null && canGenerate && !startedRef.current) {
      startedRef.current = true;
      void start({ threadId, language });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on mount
  }, []);

  // Preview: ~300 ms after typing; a late answer never wins (request sequence).
  useEffect(() => {
    if (!hasDraft || share === null) return;
    const seq = ++previewSeq.current;
    const t = setTimeout(() => {
      void previewAction(itemId, share.id, { subject, markdown }).then((r) => {
        if (seq !== previewSeq.current) return;
        setPreviewHtml("html" in r ? PREVIEW_HEAD + r.html : "");
      });
    }, PREVIEW_DELAY_MS);
    return () => clearTimeout(t);
  }, [itemId, share, hasDraft, subject, markdown]);

  // Autosave: 1 s after typing; an invalid or closed answer is tolerated (the send re-validates everything).
  useEffect(() => {
    if (!dirty || locked || share === null || share.status !== "draft") return;
    const t = setTimeout(() => {
      void saveDraftAction(itemId, share.id, { subject, markdown, recipientsText: recipients }).then((r) => {
        setStatus(r.status === "saved" ? "Szkic zapisany." : "");
      });
    }, AUTOSAVE_DELAY_MS);
    return () => clearTimeout(t);
  }, [itemId, share, dirty, locked, subject, markdown, recipients]);

  function change<T>(set: (v: T) => void, v: T) {
    set(v);
    setDirty(true);
    setProblem(null);
  }

  function regenerate(lang: "en" | "pl"): boolean {
    if (edited && !window.confirm("Wygenerowanie od nowa odrzuci Twoje poprawki. Kontynuować?")) return false;
    setStatus("");
    setProblem(null);
    void start({ threadId, language: lang });
    return true;
  }

  function addRecipient(a: string) {
    if (
      recipients
        .toLowerCase()
        .split(/[,;\s]+/)
        .includes(a)
    )
      return;
    change(setRecipients, recipients.trim() === "" ? a : `${recipients.trim().replace(/[,;]+$/, "")}, ${a}`);
  }

  async function send(confirmUncertain: boolean) {
    if (share === null || sending) return;
    setSending(true);
    setProblem(null);
    try {
      const r = await sendAction(itemId, share.id, {
        subject,
        markdown,
        recipientsText: recipients,
        ...(confirmUncertain ? { confirmUncertain: true } : {}),
      });
      // Fallback until the composer gets its own partial copy: a partial send shows the sent block.
      if (r.status === "sent" || r.status === "partial") {
        setSentNow(true);
        setUncertain(false);
        setStatus("");
        router.refresh();
      } else if (r.status === "uncertain") {
        setUncertain(true);
      } else {
        setProblem(sendProblem(r));
      }
    } catch {
      setProblem("Nie udało się wysłać wiadomości. Szkic i adresy zachowano.");
    } finally {
      setSending(false);
    }
  }

  async function copy(slack: boolean) {
    const text = withSource(markdown, source, language);
    try {
      await navigator.clipboard.writeText(slack ? copyForSlack(text) : text);
      setStatus(slack ? "Skopiowano dla Slacka." : "Skopiowano Markdown.");
    } catch {
      setStatus("Schowek jest niedostępny. Zaznacz i skopiuj treść edytora.");
    }
  }

  const smtpOff = smtpMissing.length > 0;
  const canSend =
    hasDraft &&
    !generating &&
    !locked &&
    !smtpOff &&
    subject.trim() !== "" &&
    markdown.trim() !== "" &&
    recipients.trim() !== "";
  const failedRow = share !== null && share.status === "generation_failed";

  return (
    <Card title="Podsumuj i wyślij" id="share" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* basis-64: below ~400 px the link wraps under the sentence instead of squeezing it into half the card. */}
        <p className="min-w-0 grow basis-64 text-text-muted">
          Podsumuj i wyślij → sprawdź treść → wyślij. EN jest domyślne dla międzynarodowego zespołu. Zmiana języka nie
          tłumaczy automatycznie ręcznych poprawek.
        </p>
        <Link
          href={`/items/${encodeURIComponent(itemId)}?thread=${threadId}`}
          className="inline-flex min-h-11 items-center text-small underline underline-offset-4"
        >
          Wróć do materiału
        </Link>
      </div>

      {generating && (
        <div className="space-y-3" data-share-generating="1">
          <p className="text-small text-text-muted">Generowanie notatki…</p>
          <pre className="min-h-40 rounded-md border bg-surface-raised p-3 font-mono text-mono wrap-anywhere whitespace-pre-wrap">
            {live?.text}
          </pre>
          <Button type="button" variant="outline" className="min-h-11" onClick={() => void stop()}>
            Zatrzymaj
          </Button>
        </div>
      )}

      {!generating && (failedRow || (share === null && failedEnd)) && (
        <div className="space-y-3 rounded-md border border-destructive px-3 py-2" data-share-state="failed">
          <p className="text-small font-semibold">Nie udało się przygotować notatki</p>
          <p className="text-small text-text-muted">
            {share === null
              ? endText(live?.phase as ShareEnd, live?.reason ?? null)
              : share.reason === "interrupted"
                ? "Połączenie przerwane."
                : (share.reason && REFUSAL_TEXT[share.reason]) || "Generowanie nie zakończyło się."}
            {share !== null && share.markdown !== "" ? " Zachowano otrzymany tekst." : ""}
          </p>
          {share !== null && share.markdown !== "" && (
            <pre className="max-h-60 overflow-auto rounded-md border bg-surface-raised p-3 font-mono text-mono wrap-anywhere whitespace-pre-wrap">
              {share.markdown}
            </pre>
          )}
          {canGenerate ? (
            <Button type="button" variant="outline" className="min-h-11" onClick={() => regenerate(language)}>
              {share === null ? "Spróbuj ponownie" : "Wygeneruj ponownie"}
            </Button>
          ) : (
            refusal && <p className="text-small text-text-muted">{refusal.text}</p>
          )}
        </div>
      )}

      {hasDraft && !generating && (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <label className="block text-small md:col-span-3">
              <span className="mb-2 block text-text-muted">Sugerowany temat</span>
              <Input
                value={subject}
                disabled={locked}
                maxLength={200}
                onChange={(e) => change(setSubject, e.target.value)}
              />
            </label>
            <FilterSelect
              id="share-language"
              label="Język treści"
              value={language}
              disabled={locked || generating || !canGenerate}
              onChange={(e) => {
                const next = e.target.value === "pl" ? "pl" : "en";
                const before = language;
                setLanguage(next);
                if (!regenerate(next)) setLanguage(before);
              }}
            >
              <option value="en">EN</option>
              <option value="pl">PL</option>
            </FilterSelect>
          </div>

          <div className="space-y-2">
            <label className="block text-small">
              <span className="mb-2 block text-text-muted">Odbiorcy (adresy po przecinku)</span>
              <Input
                value={recipients}
                disabled={locked}
                autoComplete="off"
                aria-invalid={problem !== null && /adres|odbiorc/i.test(problem) ? true : undefined}
                aria-describedby={problem ? "share-problem" : undefined}
                onChange={(e) => change(setRecipients, e.target.value)}
              />
            </label>
            {recent.length > 0 && !locked && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-small text-text-muted">Ostatnio:</span>
                {recent.map((a) => (
                  <Button
                    key={a}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    onClick={() => addRecipient(a)}
                  >
                    {a}
                  </Button>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-8 xl:grid-cols-2">
            <label className="block text-small">
              <span className="mb-3 block">Edytuj Markdown</span>
              <Textarea
                className="min-h-80 font-mono text-mono xl:min-h-140"
                value={markdown}
                disabled={locked}
                onChange={(e) => change(setMarkdown, e.target.value)}
              />
            </label>
            <div>
              <p className="mb-3 text-small">Podgląd wiadomości</p>
              <iframe
                title="Podgląd wiadomości"
                sandbox=""
                srcDoc={previewHtml}
                className="h-96 w-full rounded-md border xl:h-140"
              />
            </div>
          </div>

          {smtpOff && (
            <p className="text-small text-text-muted" data-share-state="smtp_unconfigured">
              Wysyłka niedostępna: brakuje konfiguracji SMTP ({smtpMissing.join(", ")}). Kopiowanie działa.
            </p>
          )}

          {sent && (
            <div role="status" className="rounded-md border px-3 py-2" data-share-state="sent">
              <p className="font-semibold">Przekazano do wysyłki</p>
              <p className="text-small text-text-muted">
                {recipients}
                {share?.sentAt ? ` · ${share.sentAt}` : ""}
              </p>
              <p className="text-small text-text-muted">
                Serwer SMTP przyjął wiadomość. Nie jest to potwierdzenie dostarczenia.
              </p>
            </div>
          )}

          {uncertain && !sent && (
            <div className="space-y-2 rounded-md border border-warning px-3 py-2" data-share-state="uncertain">
              <p className="text-small font-semibold">Nie wiadomo, czy wiadomość wyszła</p>
              <p className="text-small text-text-muted">
                Połączenie z serwerem SMTP urwało się bez odpowiedzi. Sprawdź skrzynkę, zanim wyślesz ponownie.
              </p>
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={!canSend}
                onClick={() => {
                  if (window.confirm("Poprzednia wiadomość mogła dotrzeć. Wysłać ponownie?")) void send(true);
                }}
              >
                Wyślij ponownie
              </Button>
            </div>
          )}

          {problem && (
            <p id="share-problem" role="alert" className="text-small text-destructive">
              {problem}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            {!uncertain && !sent && (
              <Button type="button" className="min-h-11" disabled={!canSend} onClick={() => void send(false)}>
                {sending ? "Wysyłanie…" : "Wyślij"}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={markdown.trim() === ""}
              onClick={() => void copy(false)}
            >
              Kopiuj Markdown
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={markdown.trim() === ""}
              onClick={() => void copy(true)}
            >
              Kopiuj dla Slacka
            </Button>
            {canGenerate ? (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11"
                disabled={sending}
                onClick={() => regenerate(language)}
              >
                Wygeneruj ponownie
              </Button>
            ) : (
              refusal && <p className="self-center text-small text-text-muted">{refusal.text}</p>
            )}
          </div>
        </>
      )}

      <p role="status" aria-live="polite" className="min-h-5 text-small text-text-muted">
        {status}
      </p>
    </Card>
  );
}
