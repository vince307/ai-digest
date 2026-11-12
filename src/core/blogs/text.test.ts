import { describe, expect, it } from "vitest";
import { htmlToText, isIncompleteFeedText } from "./text";

const filler = (n: number) => "x".repeat(n);

describe("htmlToText", () => {
  it("keeps paragraph breaks, decodes entities and drops scripts and styles", () => {
    const html = `<style>p{color:red}</style><p>One &amp; two</p><script>alert(1)</script><p>Three&nbsp;four &lt;b&gt;</p>`;
    expect(htmlToText(html)).toBe("One & two\n\nThree four <b>");
  });

  it("turns br and list items into line breaks and collapses spaces per line", () => {
    expect(htmlToText("<p>a   b<br>c</p><ul><li>one</li><li>two</li></ul>")).toBe("a b\nc\n\none\ntwo");
  });
});

describe("isIncompleteFeedText", () => {
  it("is incomplete with no body field", () => {
    expect(isIncompleteFeedText(null)).toBe(true);
  });

  it("is incomplete at 499 characters and complete at 500", () => {
    expect(isIncompleteFeedText(filler(499))).toBe(true);
    expect(isIncompleteFeedText(filler(500))).toBe(false);
  });

  it.each(["Read more", "Continue reading", "…", "[…]", "[...]", "READ MORE »", "Read more.  "])(
    "is incomplete when a long text ends with %j",
    (marker) => {
      expect(isIncompleteFeedText(`${filler(600)} ${marker}`)).toBe(true);
    },
  );

  it("is complete when the marker is only in the middle", () => {
    expect(isIncompleteFeedText(`Read more about it. ${filler(600)}`)).toBe(false);
  });
});
