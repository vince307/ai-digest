import Link from "next/link";
import { LandingMark } from "./landing-mark";

export function LandingHeader() {
  return (
    <header className="nav wrap">
      <Link className="brand" href="/" aria-label="AI Digest — strona główna">
        <LandingMark />
        AI Digest
        <span className="beta">BETA</span>
      </Link>
      <nav aria-label="Nawigacja główna">
        <a href="#jak-dziala">Jak to działa</a>
        <a href="#podglad">Zajrzyj do środka</a>
      </nav>
      {/* The label is its own element: the smoke scripts read >Zaloguj< from the server HTML. */}
      <Link className="login" href="/login">
        <span>Zaloguj</span> <span aria-hidden="true">↗</span>
      </Link>
    </header>
  );
}
