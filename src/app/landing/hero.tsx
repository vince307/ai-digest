import { LandingMark } from "./landing-mark";

export function Hero() {
  return (
    <section className="hero wrap">
      <div className="hero-copy">
        <div className="eyebrow">
          <span className="dot" /> TWÓJ FILTR NA ŚWIAT AI
        </div>
        <h1>
          Mniej szumu.{" "}
          <span className="line">
            Więcej <span className="gradient-text">konkretów.</span>
          </span>
        </h1>
        <p className="lead">
          Nowe narzędzia. Kolejne filmy. Dziesiątki otwartych kart.
          <br className="desktop" /> AI Digest wyłapuje to, co warto znać — żebyś miał
          <br className="desktop" /> więcej czasu na to, co chcesz zbudować.
        </p>
        <div className="actions">
          <a className="button primary" href="#newsletter">
            Zapisz się na newsletter <span aria-hidden="true">↗</span>
          </a>
          <a className="text-link" href="#podglad">
            Zobacz przykład <span aria-hidden="true">↓</span>
          </a>
        </div>
        <p className="hero-note">
          <span className="mini-line" /> Dla developerów, którzy chcą używać AI. Nie śledzić wszystko.
        </p>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="orbital orbit-one" />
        <div className="orbital orbit-two" />
        <div className="signal-core">
          <LandingMark />
        </div>
        <span className="orbit-label ol-one">Claude Code</span>
        <span className="orbit-label ol-two">MCP</span>
        <span className="orbit-label ol-three">Agenci</span>
        <span className="orbit-label ol-four">Cursor</span>
        <span className="orbit-label ol-five">Workflows</span>
        <span className="orbit-caption">od informacji do działania</span>
      </div>
    </section>
  );
}
