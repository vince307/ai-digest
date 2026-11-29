import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NewsletterPage } from "./newsletter-page";

const html = (props: Parameters<typeof NewsletterPage>[0]) =>
  renderToStaticMarkup(createElement(NewsletterPage, props));

describe("the confirm page", () => {
  it("with a token shows one POST form to the door with a hidden token and the button", () => {
    const out = html({ kind: "confirm", token: "abc_DEF-123" });
    expect(out).toContain('method="post"');
    expect(out).toContain('action="/api/newsletter/confirm"');
    expect(out).toContain('type="hidden"');
    expect(out).toContain('name="token"');
    expect(out).toContain('value="abc_DEF-123"');
    expect(out).toContain("Potwierdź zapis");
    expect(out).not.toMatch(/method="get"/i);
  });

  it.each([
    ["ok", "Zapis potwierdzony."],
    ["invalid", "Ten link wygasł albo jest nieznany."],
    ["full", "Lista jest pełna."],
    ["error", "Nie udało się."],
  ])("state %s shows its text and no form", (state, text) => {
    const out = html({ kind: "confirm", state });
    expect(out).toContain(text);
    expect(out).not.toContain("<form");
  });

  it("neither a token nor a state shows the invalid text", () => {
    expect(html({ kind: "confirm" })).toContain("Ten link wygasł albo jest nieznany.");
    expect(html({ kind: "confirm", token: "" })).toContain("Ten link wygasł albo jest nieznany.");
  });

  it("an unknown state word or an oversized token is the invalid text, never echoed", () => {
    const bad = html({ kind: "confirm", state: "<script>x</script>" });
    expect(bad).toContain("Ten link wygasł albo jest nieznany.");
    expect(bad).not.toContain("script");
    const big = html({ kind: "confirm", token: "x".repeat(201) });
    expect(big).not.toContain("<form");
    expect(big).not.toContain("xxxxxxxx");
  });

  it("a state wins over a token and the token is escaped", () => {
    expect(html({ kind: "confirm", token: "t", state: "ok" })).not.toContain("<form");
    expect(html({ kind: "confirm", token: '"><b>' })).not.toContain("<b>");
  });
});

describe("the unsubscribe page", () => {
  it("with a token shows one POST form and the button", () => {
    const out = html({ kind: "unsubscribe", token: "tok" });
    expect(out).toContain('action="/api/newsletter/unsubscribe"');
    expect(out).toContain('method="post"');
    expect(out).toContain("Wypisz mnie");
  });
  it.each([
    ["done", "Adres usunięty."],
    ["error", "Nie udało się."],
  ])("state %s", (state, text) => {
    expect(html({ kind: "unsubscribe", state })).toContain(text);
  });
  it("a confirm-only state word is the invalid text here", () => {
    const out = html({ kind: "unsubscribe", state: "full" });
    expect(out).not.toContain("Lista jest pełna.");
    expect(out).toContain("Ten link wygasł albo jest nieznany.");
  });
});
