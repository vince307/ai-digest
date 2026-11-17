import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SummarySections, SummaryView, stampSeconds, type SummaryData } from "./summary-view";

const summary: SummaryData = {
  tldr: "Krótko o agentach",
  whats_new: ["Nowa rzecz"],
  for_whom: "Dla twórców",
  verdict: "watch",
  verdict_reason: "Warto, bo praktyczne",
  highlights: [{ t: "01:05", note: "moment" }],
  tags: ["agents"],
};

describe("SummaryView", () => {
  it("renders the verdict badge, its reason, the four sections and the tags", () => {
    const html = renderToStaticMarkup(createElement(SummaryView, { summary: summary }));
    expect(html).toContain("Warto obejrzeć");
    expect(html).toContain("Warto, bo praktyczne");
    for (const heading of ["W skrócie", "Co nowego", "Dla kogo", "Fragmenty"]) expect(html).toContain(heading);
    expect(html).toContain("Krótko o agentach");
    expect(html).toContain("agents");
  });

  it("leaves out the empty lists", () => {
    const html = renderToStaticMarkup(
      createElement(SummaryView, { summary: { ...summary, whats_new: [], highlights: [], tags: [] } }),
    );
    expect(html).not.toContain("Co nowego");
    expect(html).not.toContain("Fragmenty");
  });
});

describe("SummarySections", () => {
  it("links a highlight to its moment only when a video url is given", () => {
    expect(
      renderToStaticMarkup(createElement(SummarySections, { summary, videoUrl: "https://y.example/watch?v=1" })),
    ).toContain('href="https://y.example/watch?v=1&amp;t=65s"');
    expect(renderToStaticMarkup(createElement(SummarySections, { summary }))).not.toContain("href=");
  });

  it("stampSeconds reads mm:ss and h:mm:ss", () => {
    expect(stampSeconds("01:05")).toBe(65);
    expect(stampSeconds("1:01:05")).toBe(3665);
  });
});
