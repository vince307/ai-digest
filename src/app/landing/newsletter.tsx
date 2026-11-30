// The beta contact address is the owner-approved public one (decision 2026-11-22); it appears only as plain text in the
// tester form's noscript, limit and error lines (src/lib/tester-request.ts), no mailto: link is left. The newsletter and
// the tester request are two client leaves (newsletter-form.tsx, tester-form.tsx): each a POST to its public route,
// the address never in a URL, nothing stored in the browser.
import { NewsletterForm } from "./newsletter-form";
import { TesterForm } from "./tester-form";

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
        <TesterForm />
      </div>
    </section>
  );
}
