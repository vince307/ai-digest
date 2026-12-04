import { describe, expect, it } from "vitest";
import { composeDigestMail } from "./compose";
import { NO_TRANSCRIPT_TITLE, SOURCES_FAILING_TITLE, renderDigest } from "../digest/render";
import type { DigestEntry } from "../db/digests";
import { composeListMail } from "./list-mail";

const MD = "# AI Digest W49\n\n3 nowych · 2 warto obejrzeć · 1 pomiń\n\n### Film\n\nTreść.\n";
const URL = "https://digest.example.test";
const TOKEN = "tok/en+1=";

describe("composeListMail", () => {
  it("carries the owner's subject and body, plus the footer with the page URL in text and HTML", () => {
    const owner = composeDigestMail({ week: "2026-W49", slot: 5, markdown: MD });
    const m = composeListMail({ week: "2026-W49", slot: 5, markdown: MD, publicUrl: URL, unsubscribeToken: TOKEN });
    const page = `${URL}/newsletter/unsubscribe?token=${encodeURIComponent(TOKEN)}`;
    expect(m.subject).toBe(owner.subject);
    expect(m.text.startsWith(owner.text)).toBe(true);
    expect(m.text).toContain("Dostajesz ten mail, bo ten adres zapisano na newsletter AI Digest i zapis potwierdzono. Wypisz się jednym kliknięciem: " + page);
    expect(m.html).toContain(`href="${page}"`);
    expect(m.html).toContain("Wypisz się</a>");
    expect(m.html).toContain("Treść.");
  });

  it("sets the one-click headers with the API URL and the encoded token", () => {
    const m = composeListMail({ week: "2026-W49", slot: 5, markdown: MD, publicUrl: URL, unsubscribeToken: TOKEN });
    expect(m.headers).toEqual({
      "List-Unsubscribe": `<${URL}/api/newsletter/unsubscribe?token=${encodeURIComponent(TOKEN)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
  });
});

describe("composeListMail owner-only sections", () => {
  const SUMMARY = "# AI Digest W49\n\n3 nowych · 2 warto obejrzeć · 1 pomiń";
  const WATCH = "## 🎯 Warto obejrzeć\n\n### Film\n\nTreść filmu.";
  const SKIP = "## ⏭ Pomiń\n\n- [Stary](https://y.test/s) — Kanał · nuda";
  const NOTR = `## ${NO_TRANSCRIPT_TITLE}\n\n- [Bez napisów](https://y.test/n)`;
  const SRC = `## ${SOURCES_FAILING_TITLE}\n\n- Blog (blog) — błąd pobierania od 1 grudnia`;
  const md = (...blocks: string[]) => `${[SUMMARY, ...blocks].join("\n\n")}\n`;
  const mail = (markdown: string) => composeListMail({ week: "2026-W49", slot: 5, markdown, publicUrl: URL, unsubscribeToken: TOKEN });
  const owner = (markdown: string) => composeDigestMail({ week: "2026-W49", slot: 5, markdown });

  it("drops both sections with their item lines and keeps the rest and the subject", () => {
    const m = mail(md(WATCH, SKIP, NOTR, SRC));
    expect(m.text).not.toContain(NO_TRANSCRIPT_TITLE);
    expect(m.text).not.toContain(SOURCES_FAILING_TITLE);
    expect(m.text).not.toContain("Bez napisów");
    expect(m.text).not.toContain("błąd pobierania");
    expect(m.html).not.toContain("Bez napisów");
    expect(m.html).not.toContain("Źródła z błędami");
    expect(m.text).toContain("3 nowych · 2 warto obejrzeć · 1 pomiń");
    expect(m.text).toContain("Treść filmu.");
    expect(m.text).toContain("Stary");
    expect(m.subject).toBe(owner(md(WATCH, SKIP, NOTR, SRC)).subject);
  });

  it("cuts only the section that is present", () => {
    const a = mail(md(WATCH, NOTR));
    expect(a.text).not.toContain("Bez napisów");
    expect(a.text).toContain("Treść filmu.");
    const b = mail(md(WATCH, SRC));
    expect(b.text).not.toContain("błąd pobierania");
    expect(b.text).toContain("Treść filmu.");
  });

  it("cuts a middle section up to the next heading only", () => {
    const m = mail(md(WATCH, NOTR, SKIP, SRC));
    expect(m.text).not.toContain("Bez napisów");
    expect(m.text).toContain("Stary");
    expect(m.text).not.toContain("błąd pobierania");
  });

  it("leaves a digest with neither section byte-identical to the owner text before the footer", () => {
    const markdown = md(WATCH, SKIP);
    const o = owner(markdown);
    const m = mail(markdown);
    expect(m.text.startsWith(o.text)).toBe(true);
    expect(m.text.slice(o.text.length)).toMatch(/^\s*Dostajesz ten mail/);
  });

  it("keeps the separator a single blank line and one trailing newline at the cut", () => {
    const m = mail(md(WATCH, NOTR, SKIP, SRC));
    const base = owner(md(WATCH, SKIP)).text;
    expect(m.text.slice(0, base.length)).not.toMatch(/\n\n\n/);
    expect(base.endsWith("\n")).toBe(true);
    expect(base.endsWith("\n\n")).toBe(false);
    expect(owner(md(WATCH, SKIP)).text).toBe(m.text.slice(0, owner(md(WATCH, SKIP)).text.length));
  });
});

describe("composeListMail over real renderDigest output (OB-432)", () => {
  const entry = (id: string, over: Partial<DigestEntry>): DigestEntry => ({
    id,
    title: `Tytuł ${id}`,
    url: `https://www.youtube.com/watch?v=${id}`,
    publishedAt: "2026-11-05T10:00:00Z",
    durationSec: 1440,
    sourceId: "UC1",
    section: "summary",
    verdict: "watch",
    summary: {
      ok: true,
      summary: {
        tldr: "Krótko o agentach.",
        whats_new: ["a"],
        for_whom: "Dla devów.",
        verdict: "watch",
        verdict_reason: "Warto.",
        highlights: [],
        tags: [],
      },
    },
    summaryFailed: false,
    textComplete: null,
    ...over,
  });

  it("strips the owner sections the renderer really emits and keeps the rest", () => {
    const { text } = renderDigest({
      week: 49,
      buildDate: new Date("2026-12-04T05:00:00Z"),
      entries: [
        entry("w1", {}),
        entry("n1", { title: "Bez napisów", section: "no_transcript", verdict: null, summary: null, durationSec: null }),
      ],
      labels: new Map([["UC1", "@Kanał"]]),
      sources: [{ source: "Blog Testowy", kind: "blog", problem: "failed", since: "2026-12-01" }],
    });
    expect(text).toContain(`## ${NO_TRANSCRIPT_TITLE}`);
    expect(text).toContain(`## ${SOURCES_FAILING_TITLE}`);
    const m = composeListMail({ week: "2026-W49", slot: 5, markdown: text, publicUrl: URL, unsubscribeToken: TOKEN });
    for (const part of [m.text, m.html]) {
      expect(part).not.toContain("Bez transkryptu");
      expect(part).not.toContain("Źródła z błędami");
      expect(part).not.toContain("Bez napisów");
      expect(part).not.toContain("Blog Testowy");
      expect(part).toContain("Krótko o agentach.");
    }
  });
});
