"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import {
  NOTE_MAX,
  TESTER_COPY,
  TESTER_ENDPOINT,
  messageFor,
  statusFor,
  testerBody,
  type TesterStatus,
} from "@/lib/tester-request";

const noop = () => () => undefined;

type View = "idle" | "sending" | TesterStatus;

// The „chcę testować” form of the beta block. DESIGN-GAP 1 and 2: the kit has a mailto button here, the form and its
// words are ours (src/lib/tester-request.ts). A POST to the public route; the address is never in a URL and nothing is
// stored in the browser.
export function TesterForm() {
  // False in the server HTML, true once hydrated: the submit is enabled only when the handler exists.
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const [view, setView] = useState<View>("idle");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (view === "sending") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setView("sending");
    try {
      const response = await fetch(TESTER_ENDPOINT, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: testerBody(
          String(data.get("email") ?? ""),
          String(data.get("note") ?? ""),
          data.get("consent") === "on",
          String(data.get("website") ?? ""),
        ),
      });
      const next = statusFor(response.status);
      setView(next);
      if (next === "sent") form.reset();
    } catch {
      setView("error");
    }
  }

  const text = view === "idle" ? TESTER_COPY.idle : view === "sending" ? TESTER_COPY.sending : messageFor(view);

  return (
    <form method="post" action={TESTER_ENDPOINT} onSubmit={onSubmit} className="tester-form">
      <label htmlFor="tester-email">{TESTER_COPY.addressLabel}</label>
      <input id="tester-email" name="email" type="email" required autoComplete="email" placeholder="ty@example.com" />
      <label htmlFor="tester-note">{TESTER_COPY.noteLabel}</label>
      <textarea id="tester-note" name="note" rows={3} maxLength={NOTE_MAX} />
      <div className="hp" aria-hidden="true">
        <label htmlFor="tester-website">Strona WWW</label>
        <input id="tester-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="consent">
        <input name="consent" type="checkbox" required />
        <span>{TESTER_COPY.consent}</span>
      </label>
      <button className="button secondary" type="submit" disabled={!hydrated || view === "sending"}>
        {TESTER_COPY.submit} <span aria-hidden="true">↗</span>
      </button>
      <p className="form-status" data-state={view} role="status">
        {text}
      </p>
      <noscript>
        <p className="form-note">{TESTER_COPY.noscript}</p>
      </noscript>
    </form>
  );
}
