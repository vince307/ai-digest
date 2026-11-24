// OB-217: the disabled newsletter block must not be able to put an address into a URL, even if `disabled` is dropped
// later: no <form>, no named field, no submit button.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Newsletter } from "./newsletter";

const html = renderToStaticMarkup(createElement(Newsletter));

describe("Newsletter", () => {
  it("has no form element", () => {
    expect(html).not.toContain("<form");
  });

  it("names no field, so nothing could be serialised", () => {
    expect(html).not.toMatch(/ name=/);
  });

  it("has no submit button", () => {
    expect(html).not.toContain('type="submit"');
    expect(html).toContain('type="button"');
  });

  it("stays disabled behind its fieldset", () => {
    expect(html).toMatch(/<fieldset[^>]* disabled/);
  });

  it("keeps the space before the line break that is hidden on narrow screens", () => {
    expect(html).toMatch(/developera\. <br\/>/);
  });
});
