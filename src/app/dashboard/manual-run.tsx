"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useActionMessage, useRestoreFocus } from "@/components/reading-desk/action-message";
import { ReadOnlyNote } from "@/components/reading-desk/read-only-note";
import { Button } from "@/components/ui/button";
import { StalePageNotice } from "@/components/ui/stale-page-notice";
import { reportClientError } from "@/lib/client-error";
import { callGuarded } from "@/lib/guard-action";
import { loginRedirectUrl } from "@/lib/login-redirect";
import { createPollReporter } from "./poll-report";
import { startManualRun } from "./manual-actions";
import {
  actionsDisabled,
  BUILD_HELPER,
  isNonTerminal,
  NOT_INSTALLED_COPY,
  REQUEST_REFUSAL_COPY,
  runLine,
  scheduledNote,
  type ManualRunKind,
  type WireStatus,
} from "./manual-copy";

const POLL_MS = 2000;

/** The section's buttons, its own polite status line and the run's log; the server renders `initial`, the leaf polls. */
export function ManualRun({ initial, readOnly = false }: { initial: WireStatus; readOnly?: boolean }) {
  const [status, setStatus] = useState<WireStatus>(initial);
  // The id `startManualRun` returned: the leaf keeps polling until the newest run is at least this one.
  const [startedId, setStartedId] = useState<string | null>(null);
  // FR-018: the refusal is the message of source `manual:start` (inline, cleared by any later start); the run line below is not.
  const msg = useActionMessage("manual:start");
  const refusal = msg.inline?.text ?? null;
  const [stale, setStale] = useState(false);
  const [pending, startTransition] = useTransition();
  // Follow-up `2026-11-23-portal-client-errors` #11: the pressed button is disabled while pending; give its focus back.
  useRestoreFocus(msg, pending);
  const alive = useRef(true);
  const pollReport = useRef(createPollReporter(reportClientError));

  const poll = useCallback(async (signal?: AbortSignal): Promise<void> => {
    try {
      const res = await fetch("/api/manual-run", { cache: "no-store", signal });
      if (res.status === 401) {
        alive.current = false;
        location.assign(loginRedirectUrl(location.pathname));
        return;
      }
      if (!res.ok) {
        pollReport.current({ status: res.status });
        return;
      }
      const next = (await res.json()) as WireStatus;
      if (alive.current) setStatus(next);
    } catch {
      // a network hiccup or an abort: the next tick tries again; a throw that is not an abort is reported once per load
      if (!signal?.aborted) pollReport.current("network");
    }
  }, []);

  // A demo leaf (`readOnly`) never polls: its wire has no log and no endpoint answers it.
  const polling = !readOnly && isNonTerminal(status, startedId);
  useEffect(() => {
    alive.current = true;
    if (!polling) return;
    const ctl = new AbortController();
    const timer = setInterval(() => void poll(ctl.signal), POLL_MS);
    return () => {
      clearInterval(timer);
      ctl.abort();
      alive.current = false;
    };
  }, [polling, poll]);

  const start = (kind: ManualRunKind): void => {
    if (readOnly) return;
    msg.start();
    setStale(false);
    startTransition(async () => {
      const guarded = await callGuarded(() => startManualRun(kind));
      if (!guarded.ok) {
        // The action threw (transport or a deploy under this page): the request is of unknown outcome, poll shows the truth.
        if (guarded.kind === "skew") setStale(true);
        else msg.settle({ tone: "warning", text: REQUEST_REFUSAL_COPY.io });
        await poll();
        return;
      }
      const result = guarded.value;
      if (result.ok) {
        setStartedId(result.id);
        await poll();
      } else {
        msg.settle({ tone: "warning", text: REQUEST_REFUSAL_COPY[result.reason] });
        await poll();
      }
    });
  };

  const disabled = readOnly || pending || actionsDisabled(status);
  const run = status.latest;
  const line = status.installed ? runLine(run, startedId) : null;
  const note = scheduledNote(status);
  const failure = run !== null && (run.outcome === "failed" || run.outcome === "partial");
  const hasLog = run !== null && run.log !== null && run.log !== "" && (startedId === null || run.id >= startedId);
  const open = startedId !== null || run?.outcome === "running";

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" className="h-11" disabled={disabled} onClick={() => start("fetch")}>
          Pobierz teraz
        </Button>
        <Button type="button" className="h-11" disabled={disabled} onClick={() => start("build-digest")}>
          Zbuduj digest teraz
        </Button>
      </div>
      <p className="mt-2 text-small text-text-muted">{BUILD_HELPER}</p>
      {readOnly && <ReadOnlyNote className="mt-2" />}
      {!status.installed && <p className="mt-2 text-small text-text-muted">{NOT_INSTALLED_COPY}</p>}
      {note !== null && refusal !== note && <p className="mt-2 text-small text-text-muted">{note}</p>}
      {stale && (
        <div className="mt-2">
          <StalePageNotice />
        </div>
      )}
      {refusal !== null && <p className="mt-2 text-small text-warning">{refusal}</p>}
      <p role="status" aria-label="Ręczny przebieg" className="mt-3 min-h-6 text-small">
        {line}
      </p>
      {hasLog && (
        <details className="mt-2" open={open}>
          <summary className="cursor-pointer text-small font-medium">
            {failure ? "Zobacz dziennik" : "Dziennik przebiegu"}
          </summary>
          <pre className="mt-3 max-h-64 overflow-auto rounded-md border bg-surface p-4 font-mono text-mono">
            {run?.log}
          </pre>
        </details>
      )}
    </div>
  );
}
