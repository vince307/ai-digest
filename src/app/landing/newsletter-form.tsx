"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import {
  SIGNUP_COPY,
  SIGNUP_ENDPOINT,
  messageFor,
  signupBody,
  statusFor,
  type SignupStatus,
} from "@/lib/newsletter-signup";

const noop = () => () => undefined;

type View = "idle" | "sending" | SignupStatus;

export function NewsletterForm() {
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
      const response = await fetch(SIGNUP_ENDPOINT, {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: signupBody(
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

  const text = view === "idle" ? SIGNUP_COPY.idle : view === "sending" ? SIGNUP_COPY.sending : messageFor(view);

  return (
    <form method="post" action={SIGNUP_ENDPOINT} onSubmit={onSubmit} className="newsletter-form">
      <label htmlFor="newsletter-email">Twój adres e-mail</label>
      <div className="email-row">
        <input
          id="newsletter-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          placeholder="ty@example.com"
        />
        <button className="button primary" type="submit" disabled={!hydrated || view === "sending"}>
          Zapisz mnie <span aria-hidden="true">↗</span>
        </button>
      </div>
      <div className="hp" aria-hidden="true">
        <label htmlFor="newsletter-website">Strona WWW</label>
        <input id="newsletter-website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <label className="consent">
        <input name="consent" type="checkbox" required />
        <span>Chcę otrzymywać newsletter AI Digest na podany adres.</span>
      </label>
      <p className="form-status" data-state={view} role="status">
        {text}
      </p>
      <p className="form-note">{SIGNUP_COPY.privacy}</p>
      <noscript>
        <p className="form-note">{SIGNUP_COPY.noscript}</p>
      </noscript>
    </form>
  );
}
