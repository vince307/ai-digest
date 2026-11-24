import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: (p: { href: string; children: unknown; className?: string }) =>
    createElement("a", { href: p.href, className: p.className, "data-next-link": "1" }, p.children as string),
}));
vi.mock("@/lib/client-error", () => ({ reportClientError: vi.fn(async () => true) }));

import LandingError from "./error";

describe("landing error boundary", () => {
  const html = renderToStaticMarkup(createElement(LandingError, { error: new Error("boom"), retry: () => {} }));

  it("offers exactly one plain login link, the retry button and the title", () => {
    expect(html.match(/href="\/login"/g)).toHaveLength(1);
    expect(html).toMatch(/<a [^>]*href="\/login"[^>]*>Zaloguj<\/a>/);
    expect(html).not.toContain("data-next");
    expect(html).toContain(">Spróbuj ponownie</button>");
    expect(html).toContain(">Coś poszło nie tak<");
    expect(html).toContain("Nie udało się wyświetlić tej strony. Odśwież ją albo przejdź do logowania.");
  });

  it("makes no report promise and renders inside the landing scope, never the error message", () => {
    expect(html).not.toContain("dziennik");
    expect(html).not.toContain("boom");
    expect(html).toMatch(/^<div class="dark signal-landing">/);
  });
});
