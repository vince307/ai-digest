import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { DigestEntry } from "../db/digests";
import { renderDigest } from "../digest/render";
import type { Summary } from "../summarise/schema";
import { composeDigestMail, ComposeError } from "./compose";

const BUILD = new Date("2026-11-13T05:00:00Z");
const labels = new Map([["UC1", "@IndyDevDan"]]);

function summary(over: Partial<Summary> = {}): Summary {
  return {
    tldr: "Krótko o agentach.",
    whats_new: ["a"],
    for_whom: "Dla devów.",
    verdict: "watch",
    verdict_reason: "Warto.",
    highlights: [{ t: "03:12", note: "x" }],
    tags: [],
    ...over,
  };
}

function watchEntry(id: string, title = `Tytuł ${id}`, over: Partial<Summary> = {}): DigestEntry {
  const s = summary(over);
  return {
    id,
    title,
    url: `https://www.youtube.com/watch?v=${id}`,
    publishedAt: "2026-11-05T10:00:00Z",
    durationSec: 1440,
    sourceId: "UC1",
    section: "summary",
    verdict: s.verdict,
    summary: { ok: true, summary: s },
    summaryFailed: false,
    textComplete: null,
  };
}

function render(week: number, entries: DigestEntry[]) {
  return renderDigest({ week, buildDate: BUILD, entries, labels, sources: [] });
}

function watchEntries(n: number): DigestEntry[] {
  return Array.from({ length: n }, (_, i) => watchEntry(`w${i}`));
}

describe("composeDigestMail subject", () => {
  it("names the week and the watch count", () => {
    const { text } = render(45, watchEntries(3));
    expect(composeDigestMail({ week: "2026-W45", markdown: text }).subject).toBe(
      "AI Digest W45 — 3 warto obejrzeć",
    );
  });

  it("keeps the two-digit week label and a zero count", () => {
    const { text } = render(3, []);
    expect(composeDigestMail({ week: "2027-W03", markdown: text }).subject).toBe(
      "AI Digest W03 — 0 warto obejrzeć",
    );
  });

  it.each([0, 1, 5])("round-trips the renderDigest watch count %i", (n) => {
    const { text, counts } = render(45, watchEntries(n));
    expect(counts.watch).toBe(n);
    expect(composeDigestMail({ week: "2026-W45", markdown: text }).subject).toBe(
      `AI Digest W45 — ${n} warto obejrzeć`,
    );
  });

  it("refuses a file without the summary line, naming the week", () => {
    expect(() => composeDigestMail({ week: "2026-W45", markdown: "# AI Digest\n\nbrak\n" })).toThrow(
      ComposeError,
    );
    expect(() => composeDigestMail({ week: "2026-W45", markdown: "# AI Digest\n\nbrak\n" })).toThrow(
      /2026-W45/,
    );
  });

  it("refuses a non-numeric count", () => {
    const md = "# AI Digest\n\nx nowych · x warto obejrzeć · 0 przejrzeć · 0 pomiń\n";
    expect(() => composeDigestMail({ week: "2026-W45", markdown: md })).toThrow(ComposeError);
  });
});

describe("composeDigestMail parts", () => {
  it("sends the stored Markdown byte for byte as the text part", () => {
    const { text } = render(45, watchEntries(2));
    expect(composeDigestMail({ week: "2026-W45", markdown: text }).text).toBe(text);
  });

  it("wraps the HTML in a Polish document with a style block and rendered headings and links", () => {
    const { text } = render(45, watchEntries(1));
    const { html } = composeDigestMail({ week: "2026-W45", markdown: text });
    expect(html.startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('lang="pl"');
    expect(html.toLowerCase()).toContain('charset="utf-8"');
    expect(html).toContain("<style>");
    expect(html).toContain("<h1 style=");
    expect(html).toContain("<h2 style=");
    expect(html).toContain('<a href="https://www.youtube.com/watch?v=w0" style="');
  });

  it("lays the mail out inline: a 640 px column, a muted meta line, lists and rules", () => {
    const { text } = render(45, watchEntries(2));
    const { html } = composeDigestMail({ week: "2026-W45", markdown: text });
    expect(html).toMatch(/<body>\n<div style="max-width:640px;margin:0 auto;[^"]*">/);
    expect(html).toMatch(/<\/h3>\n<p style="margin:0 0 10px;color:#6b6b6b;font-size:13px">IndyDevDan · 24 min · 2026-11-05<\/p>/);
    expect(html).toMatch(/<ul style="[^"]+">\n<li style="[^"]+">a<\/li>/);
    expect(html).toMatch(/<hr style="[^"]+">/);
    expect(html).toMatch(/<p style="margin:0 0 10px"><strong>TL;DR<\/strong> Krótko/);
  });

  it("composes an empty week normally", () => {
    const { text } = render(45, []);
    expect(text).toContain("Brak nowych pozycji od poprzedniego digestu.");
    const mail = composeDigestMail({ week: "2026-W45", markdown: text });
    expect(mail.html).toContain("Brak nowych pozycji od poprzedniego digestu.");
  });

  it("escapes third-party HTML and refuses javascript: links end to end", () => {
    const evil = watchEntry("e1", "Why <div> soup & <script>alert(1)</script>", {
      verdict_reason: "<img src=x onerror=alert(1)> [t](javascript:alert(1))",
      tldr: "<img src=x onerror=alert(1)> [t](javascript:alert(1))",
    });
    const { text } = render(45, [evil]);
    const { html } = composeDigestMail({ week: "2026-W45", markdown: text });
    expect(html).toContain("&lt;div&gt;");
    expect(html).toContain("&amp;");
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<div>");
    expect(html.match(/<div/g)).toHaveLength(1);
    expect(html).not.toContain('href="javascript:');
  });

  it("counts only video watch verdicts in the subject when posts are listed", () => {
    const post: DigestEntry = {
      ...watchEntry("p1"),
      section: "post",
      sourceId: "https://simonwillison.net/atom/everything/",
      url: "https://simonwillison.net/p1",
      durationSec: null,
      textComplete: true,
    };
    const { text } = render(45, [...watchEntries(2), post]);
    expect(text).toContain("blogi: 1");
    expect(composeDigestMail({ week: "2026-W45", markdown: text }).subject).toBe("AI Digest W45 — 2 warto obejrzeć");
  });
});

describe("composeDigestMail automatic pick subject", () => {
  const skipEntry = (id: string): DigestEntry => watchEntry(id, `Tytuł ${id}`, { verdict: "skip", verdict_reason: "Nie." });
  const PREVIOUS_SUMMARY_LINE = /^\d+ nowych · (\d+) warto obejrzeć · /m;

  it("names the pick in the subject without claiming a watch", () => {
    const { text } = render(45, [skipEntry("s1"), skipEntry("s2")]);
    expect(text).toContain(" · wybór automatyczny: 1\n");
    expect(composeDigestMail({ week: "2026-W45", markdown: text }).subject).toBe(
      "AI Digest W45 — 0 warto obejrzeć, 1 wybór automatyczny",
    );
  });

  it("keeps the plain subject for a digest with a watch item and for an old file", () => {
    const { text } = render(45, [...watchEntries(2), skipEntry("s1")]);
    expect(composeDigestMail({ week: "2026-W45", markdown: text }).subject).toBe("AI Digest W45 — 2 warto obejrzeć");
    const old = "# AI Digest\n\n0 nowych · 0 warto obejrzeć · 0 przejrzeć · 2 pomiń\n";
    expect(composeDigestMail({ week: "2026-W45", markdown: old }).subject).toBe("AI Digest W45 — 0 warto obejrzeć");
  });

  it("gives the plain subject for a suffix count other than 1", () => {
    const md = "0 nowych · 0 warto obejrzeć · 0 przejrzeć · 2 pomiń · wybór automatyczny: 2\n";
    expect(composeDigestMail({ week: "2026-W45", markdown: md }).subject).toBe("AI Digest W45 — 0 warto obejrzeć");
  });

  it("ignores a Pomiń line that ends with the suffix text", () => {
    const { text } = render(45, [watchEntry("w1")]);
    const md = `${text}\n- coś · wybór automatyczny: 1\n`;
    expect(composeDigestMail({ week: "2026-W45", markdown: md }).subject).toBe("AI Digest W45 — 1 warto obejrzeć");
  });

  it("is still read by the previous image's summary-line pattern", () => {
    const { text } = render(45, [skipEntry("s1")]);
    expect(PREVIOUS_SUMMARY_LINE.exec(text)?.[1]).toBe("0");
  });
});

describe("composeDigestMail footer option", () => {
  const MD = "# AI Digest W49\n\n3 nowych · 2 warto obejrzeć · 1 pomiń\n\n### Film\n\nTreść.\n";

  it("without a footer the output is byte-identical to the one taken before the option existed", () => {
    const r = composeDigestMail({ week: "2026-W49", slot: 5, markdown: MD });
    expect(createHash("sha256").update(JSON.stringify(r)).digest("hex")).toBe("01c7fd7f0203918492d35560d467fa017c29cab89f67492e2ab26c95767e8324");
  });

  it("a footer is appended after the text body and inside the HTML shell", () => {
    const r = composeDigestMail({ week: "2026-W49", slot: 5, markdown: MD, footer: { text: "STOPKA-TXT", html: "<p>STOPKA-HTML</p>" } });
    expect(r.text.endsWith("STOPKA-TXT")).toBe(true);
    expect(r.html.indexOf("STOPKA-HTML")).toBeGreaterThan(r.html.indexOf("Treść."));
    expect(r.html.indexOf("STOPKA-HTML")).toBeLessThan(r.html.indexOf("</div>\n</body>"));
  });
});

describe("composeDigestMail owner mail", () => {
  it("keeps the two owner-only sections, byte-identical to the output taken before the list strip existed", () => {
    const md =
      "# AI Digest W49\n\n3 nowych · 2 warto obejrzeć · 1 pomiń\n\n## 🎯 Warto obejrzeć\n\n### Film\n\nTreść.\n\n## ⚠️ Bez transkryptu\n\n- [Bez napisów](https://y.test/n)\n\n## ⚠️ Źródła z błędami\n\n- Blog (blog) — błąd pobierania od 1 grudnia\n";
    const r = composeDigestMail({ week: "2026-W49", slot: 5, markdown: md });
    expect(r.text).toContain("## ⚠️ Bez transkryptu");
    expect(r.text).toContain("## ⚠️ Źródła z błędami");
    expect(createHash("sha256").update(JSON.stringify(r)).digest("hex")).toBe("188ea01af064c176e77aeb3844b7596ffd5abb1b2e45758beaa75cd46c6ab28a");
  });
});
