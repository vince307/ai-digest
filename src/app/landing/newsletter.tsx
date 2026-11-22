// The beta contact is the owner-approved public address (decision 2026-11-22), the one exception to „no addresses in
// the repo”. The newsletter form is shown but disabled: no action, no handler, no storage (backend = a later slice).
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
            Dołącz do newslettera o AI w codziennej pracy developera.
            <br />
            Konkretne materiały. Praktyczne wnioski.
          </p>
        </div>
        <form>
          <fieldset disabled>
            <label htmlFor="newsletter-email">Twój adres e-mail</label>
            <div className="email-row">
              <input
                id="newsletter-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="ty@example.com"
              />
              <button className="button primary" type="submit">
                Zapisz mnie <span aria-hidden="true">↗</span>
              </button>
            </div>
            <label className="consent">
              <input type="checkbox" name="consent" />
              <span>Chcę otrzymywać newsletter AI Digest na podany adres.</span>
            </label>
          </fieldset>
          {/* DESIGN-GAP: owner decision 2026-11-22 (form disabled); the wording of this note is ours, awaiting acceptance. */}
          <p className="form-note">
            Wkrótce — zapisy na newsletter jeszcze nie działają. Formularz niczego nie wysyła ani nie zapisuje.
          </p>
        </form>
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
