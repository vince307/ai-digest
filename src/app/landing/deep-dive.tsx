const PROMPTS = [
  ["01", "Jak zastosować to", "w moim stacku?"],
  ["02", "Co zyskam względem", "obecnego workflow?"],
  ["03", "Daj mi checklistę", "do wypróbowania w tym tygodniu."],
] as const;

export function DeepDive() {
  return (
    <section className="deep-dive wrap">
      <div className="deep-copy">
        <span className="eyebrow">NIE KOŃCZY SIĘ NA TL;DR</span>
        <h2>
          Przeczytaj.
          <br />
          Dopytaj.
          <br />
          <span className="gradient-text">Zrób z tego użytek.</span>
        </h2>
        <p>
          Streszczenie to dopiero początek. Porównaj nowe podejście z tym, co już robisz. Wyciągnij checklistę. Podziel
          się wnioskami z zespołem.
        </p>
        <a className="text-link" href="#podglad">
          Zajrzyj do przykładowej rozmowy <span aria-hidden="true">↗</span>
        </a>
      </div>
      <div className="prompt-stack">
        {PROMPTS.map(([n, first, second]) => (
          <div className="prompt-card" key={n}>
            <span className="mono">{n}</span>
            <p>
              „{first}
              <br />
              {second}”
            </p>
            <span aria-hidden="true">↗</span>
          </div>
        ))}
      </div>
    </section>
  );
}
