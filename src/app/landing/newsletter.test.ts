// OB-217 turned live: the form posts to the route, so the address can never land in a URL (method post, no get form),
// consent is required, the honeypot is hidden from people and assistive tech, and the submit is disabled until hydration.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Newsletter } from "./newsletter";

const html = renderToStaticMarkup(createElement(Newsletter));
const tag = (re: RegExp) => html.match(re)?.[0] ?? "";

describe("Newsletter", () => {
  it("posts to the sign-up route and never uses GET", () => {
    const form = tag(/<form[^>]*>/);
    expect(form).toContain('method="post"');
    expect(form).toContain('action="/api/newsletter/subscribe"');
    expect(html).not.toContain('method="get"');
  });

  it("names the address, requires the consent and the type", () => {
    expect(tag(/<input[^>]*name="email"[^>]*>/)).toMatch(/type="email"/);
    expect(tag(/<input[^>]*name="email"[^>]*>/)).toContain("required");
    expect(tag(/<input[^>]*name="consent"[^>]*>/)).toContain("required");
    expect(tag(/<input[^>]*name="consent"[^>]*>/)).toContain('type="checkbox"');
  });

  it("hides the honeypot from tab order and assistive tech", () => {
    const hp = tag(/<div class="hp"[^>]*>/);
    expect(hp).toContain('aria-hidden="true"');
    const input = tag(/<input[^>]*name="website"[^>]*>/);
    expect(input).toContain('tabindex="-1"');
    expect(input).toMatch(/autocomplete="off"/i);
  });

  it("renders the submit disabled in the server HTML and has a noscript note", () => {
    expect(tag(/<button[^>]*type="submit"[^>]*>/)).toContain("disabled");
    expect(html).toContain("<noscript>");
    expect(html).toContain("Zapis wymaga włączonego JavaScriptu.");
  });

  it("has a status region and drops the old Wkrótce note", () => {
    expect(html).toMatch(/<p class="form-status"[^>]*role="status"/);
    expect(html).not.toContain("Wkrótce");
    expect(html).not.toContain("<fieldset");
  });

  it("keeps the space before the line break that is hidden on narrow screens", () => {
    expect(html).toMatch(/developera\. <br\/>/);
  });
});
