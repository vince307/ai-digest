import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SourceStates } from "../../core/status/sources";
import { SourcesView } from "./sources-view";

const render = (list: SourceStates) => renderToStaticMarkup(createElement(SourcesView, { list }));
const base = { channelsEnabled: true, statesKnown: true };

describe("SourcesView", () => {
  it("an unreadable list is the unavailable engine state, never „Brak źródeł”", () => {
    const html = render({ state: "unavailable", reason: "x" });
    expect(html).toContain("Stan jest niedostępny");
    expect(html).not.toContain("Brak źródeł");
  });

  it("a readable empty list says „Brak źródeł”", () => {
    const html = render({ ...base, sources: [] });
    expect(html).toContain("Brak źródeł");
    expect(html).not.toContain("Stan źródeł jest niedostępny");
  });

  it("unknown states add the „Stan źródeł jest niedostępny” line", () => {
    const html = render({ ...base, statesKnown: false, sources: [] });
    expect(html).toContain("Stan źródeł jest niedostępny");
  });
});
