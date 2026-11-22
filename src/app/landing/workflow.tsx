export function Workflow() {
  return (
    <section className="workflow wrap" id="jak-dziala">
      <div className="section-intro">
        <div>
          <span className="eyebrow">OD ŹRÓDŁA DO SKRZYNKI</span>
          <h2>
            Ty wybierasz kierunek.
            <br />
            Resztę porządkuje digest.
          </h2>
        </div>
        <p>
          Wiedza z kanałów i blogów, które cenisz.
          <br />
          Bez kolejnego feedu do przewijania.
        </p>
      </div>
      <div className="steps">
        <article>
          <span className="step-number mono">01 / ZBIERAJ</span>
          <div className="step-visual sources-visual" aria-hidden="true">
            <span>▷ YouTube</span>
            <span>↗ Blogi</span>
            <span>+ Twoje źródła</span>
          </div>
          <h3>Dobre źródła. Jedno miejsce.</h3>
          <p>Nowe filmy i wpisy z wybranych kanałów trafiają do wspólnego, przeszukiwalnego archiwum.</p>
        </article>
        <article>
          <span className="step-number mono">02 / WYBIERAJ</span>
          {/* Illustrative pills (sign + text), not the portal's VerdictBadge: the landing imports nothing from it. */}
          <div className="step-visual verdict-visual">
            <span className="pill watch">✓ Obejrzyj</span>
            <span className="pill skim">≋ Przejrzyj</span>
            <span className="pill skip">− Pomiń</span>
          </div>
          <h3>Wiesz, czemu warto.</h3>
          <p>Streszczenie po polsku, praktyczny werdykt i znaczniki czasu. Przejdź od razu do przydatnego fragmentu.</p>
        </article>
        <article>
          <span className="step-number mono">03 / KORZYSTAJ</span>
          <div className="step-visual mail-visual" aria-hidden="true">
            <span>▤</span>
            <div>
              Twój tydzień z AI<small>Gotowy do przeczytania.</small>
            </div>
            <span className="mail-check">✓</span>
          </div>
          <h3>Dobry piątkowy nawyk.</h3>
          <p>Tygodniowy przegląd w e-mailu. Gdy temat Cię wciągnie, otwórz materiał i dopytaj Claude’a.</p>
        </article>
      </div>
    </section>
  );
}
