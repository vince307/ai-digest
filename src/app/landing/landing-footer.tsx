import Link from "next/link";
import { LandingMark } from "./landing-mark";

export function LandingFooter() {
  return (
    <footer className="wrap">
      <Link className="brand" href="/">
        <LandingMark />
        AI Digest
      </Link>
      <span>Mniej kart. Więcej pomysłów.</span>
      <span className="mono">PROJEKT SIGNAL / 2026</span>
    </footer>
  );
}
