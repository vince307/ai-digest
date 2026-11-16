import { describe, expect, it } from "vitest";
import { composeShareMail } from "./share-mail";

const source = { title: "Film [1]", url: "https://www.youtube.com/watch?v=abc" };

describe("composeShareMail", () => {
  it("builds subject, text and html with the code-made source line and the language eyebrow", () => {
    const en = composeShareMail({ subject: "Temat", markdown: "## Context\n\nHello **world**", language: "en", source });
    expect(en.subject).toBe("Temat");
    expect(en.text).toContain("Hello **world**");
    expect(en.text).toContain("Source:");
    expect(en.text).toContain(source.url);
    expect(en.html).toContain("<strong>world</strong>");
    expect(en.html).toContain("AI Digest · team note");
    expect(en.html).toContain(`href="${source.url}"`);
    const pl = composeShareMail({ subject: "T", markdown: "x", language: "pl", source });
    expect(pl.html).toContain("AI Digest · notatka dla zespołu");
    expect(pl.text).toContain("Źródło:");
  });
  it("escapes raw HTML and drops javascript: links", () => {
    const m = composeShareMail({
      subject: "T",
      markdown: "<script>alert(1)</script>\n\n[x](javascript:alert(1))",
      language: "en",
      source,
    });
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&lt;script&gt;");
    expect(m.html).not.toMatch(/href="javascript:/i);
  });
  it("strips CR/LF from the subject", () => {
    expect(composeShareMail({ subject: "A\r\nBcc: x@y.com", markdown: "x", language: "en", source }).subject).not.toMatch(/[\r\n]/);
  });
});
