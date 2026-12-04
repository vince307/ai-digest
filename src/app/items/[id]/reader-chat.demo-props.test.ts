import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { chatForRole } from "./reader-chat";
import { ExampleChat, EXAMPLE_ANSWER, EXAMPLE_CALLOUT, EXAMPLE_QUESTION } from "./example-chat";

// The owner's threads (`chat.db`) are the private value here: the builder that reads them must never run for a demo.
describe("chatForRole for a demo visitor", () => {
  it("returns the example and never calls the builder that reads the owner's threads", () => {
    const build = vi.fn(() => "OWNER-THREAD-MARKER");
    const out = chatForRole("demo", build, () => "EXAMPLE");
    expect(out).toBe("EXAMPLE");
    expect(build).not.toHaveBeenCalled();
  });

  it("a demo with no example gets nothing, and a guest never gets one", () => {
    const build = vi.fn(() => "PANE");
    expect(chatForRole("demo", build)).toBeNull();
    expect(chatForRole("guest", build, () => "EXAMPLE")).toBeNull();
    expect(build).not.toHaveBeenCalled();
  });

  it("the owner still gets the live pane", () => {
    expect(
      chatForRole(
        "owner",
        () => "PANE",
        () => "EXAMPLE",
      ),
    ).toBe("PANE");
  });
});

describe("ExampleChat", () => {
  const html = renderToStaticMarkup(createElement(ExampleChat));

  it("shows the fixed example, the tag and the callout, and is fully inactive", () => {
    for (const t of ["Rozmowa o materiale", "PRZYKŁAD", EXAMPLE_QUESTION, EXAMPLE_CALLOUT, "W demo tylko podgląd"])
      expect(html).toContain(t);
    expect(html).toContain(EXAMPLE_ANSWER.slice(0, 20));
    for (const tag of html.match(/<(?:button|textarea)\b[^>]*>/g) ?? []) expect(tag).toContain("disabled");
    expect(html).not.toContain("javascript:throw");
    expect(html).toContain("Podsumuj i wyślij");
  });
});
