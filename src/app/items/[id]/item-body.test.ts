import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ItemBody } from "./item-body";

const render = (state: "busy" | "unavailable" | "ok") =>
  renderToStaticMarkup(
    createElement(ItemBody, {
      state,
      detail: createElement("i", null, "detail-slot"),
      chat: createElement("b", null, "chat-slot"),
    }),
  );

describe("ItemBody states", () => {
  it.each([
    ["busy", "Silnik właśnie pracuje"],
    ["unavailable", "Stan jest niedostępny"],
  ] as const)("%s shows the engine state and neither the detail nor the chat", (state, title) => {
    const html = render(state);
    expect(html).toContain(title);
    expect(html).not.toContain("detail-slot");
    expect(html).not.toContain("chat-slot");
  });

  it("ok shows the detail and the chat, no engine state", () => {
    const html = render("ok");
    expect(html).toContain("detail-slot");
    expect(html).toContain("chat-slot");
    expect(html).not.toContain("Stan jest niedostępny");
  });
});

describe("ItemBody without a chat (a guest)", () => {
  it("renders the detail and no chat column", () => {
    const html = renderToStaticMarkup(
      createElement(ItemBody, { state: "ok", detail: createElement("i", null, "detail-slot"), chat: null }),
    );
    expect(html).toContain("detail-slot");
    expect(html).not.toContain("wide:max-w-chat");
  });
});
