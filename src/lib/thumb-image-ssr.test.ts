// The server render of a row thumbnail is the unsettled state: no `data-thumb` word and not hidden, so a lazy image
// that never loads carries no word and counts for nothing (the settled words are proven in the browser, tests/e2e/items.spec.ts).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ThumbImage } from "../components/reading-desk/thumb-image";

describe("ThumbImage before it settles", () => {
  it("renders the image with no data-thumb and no hidden attribute", () => {
    const html = renderToStaticMarkup(createElement(ThumbImage, { src: "/thumb.jpg" }));
    expect(html).toContain("<img");
    expect(html).not.toContain("data-thumb");
    expect(html).not.toContain("hidden");
  });
});
