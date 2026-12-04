import type { Metadata } from "next";
import { DeepDive } from "./deep-dive";
import { DemoEntry } from "./demo-entry";
import { Hero } from "./hero";
import { LandingFooter } from "./landing-footer";
import { LandingHeader } from "./landing-header";
import { Newsletter } from "./newsletter";
import { ProductPreview } from "./product-preview";
import { Topics } from "./topics";
import { Workflow } from "./workflow";
import "./landing.css";

// Static on purpose: no request data, nothing from src/core (landing-imports.test.ts), so the logged-out `/` can never
// show engine state. Always dark (the `dark` class on the root div), whatever theme a visitor stored.
export const metadata: Metadata = {
  title: "AI Digest — Mniej szumu. Więcej konkretów.",
  description: "AI Digest — mniej szumu, więcej konkretów. Filmy i blogi o AI w praktyce, streszczone po polsku.",
  robots: { index: false, follow: false },
};

export default function LandingPage() {
  return (
    <div className="dark signal-landing">
      <a className="skip-link" href="#main">
        Przejdź do treści
      </a>
      <LandingHeader />
      <main id="main">
        <Hero />
        <ProductPreview />
        <Topics />
        <Workflow />
        <DeepDive />
        <Newsletter />
        <DemoEntry />
      </main>
      <LandingFooter />
    </div>
  );
}
