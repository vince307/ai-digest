// The beta contact is the owner-approved public address (decision 2026-11-22), the one exception to „no addresses in
// the repo”. The newsletter form is the one client leaf (newsletter-form.tsx): a POST to the public sign-up route, the
// address never in a URL, nothing stored in the browser.
import { NewsletterForm } from "./newsletter-form";

const BETA_HREF = "mailto:hello@ariom.cloud?subject=Chc%C4%99%20przetestowa%C4%87%20AI%20Digest";

export function Newsletter() {
  return (
    <section className="newsletter wrap" id="newsletter">
      <div className="newsletter-inner">
        <div>
          <span className="eyebrow">ZOSTAŃ W OBIEGU</span>
          <h2>
            Dobry sygnał.
            <br />
            <span className="gradient-text">Prosto do skrzynki.</span>
          </h2>
          <p>
            Dołącz do newslettera o AI w codziennej pracy developera. <br />
            Konkretne materiały. Praktyczne wnioski.
          </p>
        </div>
        <NewsletterForm />
      </div>
      <div className="beta-contact">
        <div>
          <span className="beta">EARLY ACCESS</span>
          <h3>Chcesz przetestować AI Digest?</h3>
          <p>Pomóż dopracować narzędzie, z którego sam chcesz korzystać.</p>
        </div>
        <a className="button secondary" href={BETA_HREF}>
          Napisz w sprawie testów <span aria-hidden="true">↗</span>
        </a>
      </div>
    </section>
  );
}
