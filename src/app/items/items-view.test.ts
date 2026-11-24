import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { parseItemQuery } from "../../core/status/item-query";
import type { ItemListResult } from "../../core/status/items";
import { ItemListView } from "./items-view";

const render = (list: ItemListResult) =>
  renderToStaticMarkup(createElement(ItemListView, { query: parseItemQuery({}), list }));

describe("ItemListView degraded engine", () => {
  it.each([
    [{ state: "busy" } as const, "Silnik właśnie pracuje"],
    [{ state: "unavailable", reason: "x" } as const, "Stan jest niedostępny"],
  ])("%j shows the engine state, never the empty-list text", (list, title) => {
    const html = render(list);
    expect(html).toContain(title);
    expect(html).not.toContain("Brak materiałów");
  });

  it("a readable but empty store says „Brak materiałów”, not an engine state", () => {
    const html = render({
      state: "ok",
      rows: [],
      total: 0,
      page: 1,
      pages: 1,
      weeks: [],
      sources: [],
      tags: [],
      empty: "no_items",
    });
    expect(html).toContain("Brak materiałów");
    expect(html).not.toContain("Stan jest niedostępny");
  });
});
