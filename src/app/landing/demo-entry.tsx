"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { DEMO_COPY, DEMO_ENDPOINT, demoBody, messageFor, statusFor, type DemoStatus } from "@/lib/demo-request";

const noop = () => () => undefined;

type View = "idle" | "sending" | DemoStatus;

// The „Wypróbuj demo” block. The landing is prerendered and reads no store, so the door's switch reaches it through one
// same-origin GET after hydration: nothing renders (no gap, no heading) until the answer says `open: true`. A POST to
// the public route; the address is never in a URL and nothing is stored in the browser. Copy: src/lib/demo-request.ts.
export function DemoEntry() {
  const hydrated = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("idle");

  useEffect(() => {
    let live = true;
    fetch(DEMO_ENDPOINT, { credentials: "same-origin", headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { open?: unknown } | null) => {
        if (live && body?.open === true) setOpen(true);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (view === "sending") return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setView("sending");
    try {
      const response = await fetch(DEMO_ENDPOINT, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: demoBody(
          String(data.get("email") ?? ""),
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

  if (!open) return null;
  const text = view === "idle" ? DEMO_COPY.idle : view === "sending" ? DEMO_COPY.sending : messageFor(view);

  return (
    <section className="newsletter wrap demo-entry" id="demo">
      <div className="demo-block">
        <div>
          <span className="beta">{DEMO_COPY.eyebrow}</span>
          <h3>{DEMO_COPY.heading}</h3>
          <p>{DEMO_COPY.lead}</p>
        </div>
        <form method="post" action={DEMO_ENDPOINT} onSubmit={onSubmit} className="demo-form">
          <label htmlFor="demo-email">{DEMO_COPY.addressLabel}</label>
          <input id="demo-email" name="email" type="email" required autoComplete="email" placeholder="ty@example.com" />
          <div className="hp" aria-hidden="true">
            <label htmlFor="demo-website">Strona WWW</label>
            <input id="demo-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
          </div>
          <label className="consent">
            <input name="consent" type="checkbox" required />
            <span>{DEMO_COPY.consent}</span>
          </label>
          <button className="button secondary" type="submit" disabled={!hydrated || view === "sending"}>
            {DEMO_COPY.submit} <span aria-hidden="true">↗</span>
          </button>
          <p className="form-status" data-state={view} role="status">
            {text}
          </p>
          <noscript>
            <p className="form-note">{DEMO_COPY.noscript}</p>
          </noscript>
        </form>
      </div>
    </section>
  );
}
