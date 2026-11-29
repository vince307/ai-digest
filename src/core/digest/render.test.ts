import { describe, expect, it } from "vitest";
import type { DigestEntry } from "../db/digests";
import type { Summary } from "../summarise/schema";
import type { FailingSource } from "../db/source-health";
import { renderDigest } from "./render";

const BUILD = new Date("2026-11-13T05:00:00Z");
const labels = new Map([["UC1", "@IndyDevDan"]]);

function sum(over: Partial<Summary> = {}): Summary {
  return {
    tldr: "Krótko o agentach.",
    whats_new: ["a", "b"],
    for_whom: "Dla devów.",
    verdict: "watch",
    verdict_reason: "Warto.",
    highlights: [
      { t: "03:12", note: "x" },
      { t: "14:40", note: "y" },
    ],
    tags: [],
    ...over,
  };
}

function entry(id: string, over: Partial<DigestEntry> = {}, s: Partial<Summary> = {}): DigestEntry {
  const summary = sum(s);
  return {
    id,
    title: `Tytuł ${id}`,
    url: `https://www.youtube.com/watch?v=${id}`,
    publishedAt: "2026-11-05T10:00:00Z",
    durationSec: 1440,
    sourceId: "UC1",
    section: "summary",
    verdict: summary.verdict,
    summary: { ok: true, summary },
    summaryFailed: false,
    textComplete: null,
    ...over,
  };
}

const full = (id: string, v: "watch" | "skim" | "skip", over: Partial<DigestEntry> = {}) =>
  entry(id, over, { verdict: v });

describe("renderDigest golden", () => {
  it("renders the whole file", () => {
    const entries = [
      full("w1", "watch", { publishedAt: "2026-11-03T10:00:00Z" }),
      full("w2", "watch", { publishedAt: "2026-11-04T10:00:00Z", title: "Drugi" }),
      full("k1", "skim", { publishedAt: "2026-11-05T10:00:00Z" }),
      entry("s1", { publishedAt: "2026-11-06T10:00:00Z" }, { verdict: "skip", verdict_reason: "Nic nowego." }),
      entry("s2", { publishedAt: "2026-11-07T10:00:00Z" }, { verdict: "skip", verdict_reason: "Reklama." }),
      {
        id: "n1",
        title: "Bez napisów",
        url: "https://www.youtube.com/watch?v=n1",
        publishedAt: "2026-11-09T10:00:00Z",
        durationSec: null,
        sourceId: "UC1",
        section: "no_transcript" as const,
        verdict: null,
        summary: null,
        summaryFailed: false,
        textComplete: null,
      },
    ];
    const { text, counts } = renderDigest({ week: 46, buildDate: BUILD, entries, labels, sources: [] });
    expect(counts).toEqual({ watch: 2, skim: 1, skip: 2, noTranscript: 1, unreadable: 0, posts: 0, postWatch: 0, postSkim: 0, postSkip: 0, autoPick: 0 });
    expect(text).toBe(
      [
        "# AI Digest — tydzień 46 (9–15 listopada 2026)",
        "",
        "5 nowych · 2 warto obejrzeć · 1 przejrzeć · 2 pomiń",
        "",
        "## 🎯 Warto obejrzeć",
        "",
        "### [Tytuł w1](https://www.youtube.com/watch?v=w1)",
        "",
        "IndyDevDan · 24 min · 2026-11-03",
        "",
        "**TL;DR** Krótko o agentach.",
        "",
        "**Nowe:**",
        "",
        "- a",
        "- b",
        "",
        "**Dla kogo:** Dla devów.",
        "",
        "**Fragmenty:**",
        "",
        "- 03:12 — x",
        "- 14:40 — y",
        "",
        "---",
        "",
        "### [Drugi](https://www.youtube.com/watch?v=w2)",
        "",
        "IndyDevDan · 24 min · 2026-11-04",
        "",
        "**TL;DR** Krótko o agentach.",
        "",
        "**Nowe:**",
        "",
        "- a",
        "- b",
        "",
        "**Dla kogo:** Dla devów.",
        "",
        "**Fragmenty:**",
        "",
        "- 03:12 — x",
        "- 14:40 — y",
        "",
        "## 👀 Przejrzeć",
        "",
        "### [Tytuł k1](https://www.youtube.com/watch?v=k1)",
        "",
        "IndyDevDan · 24 min · 2026-11-05",
        "",
        "**TL;DR** Krótko o agentach.",
        "",
        "**Dla kogo:** Dla devów.",
        "",
        "## ⏭ Pomiń",
        "",
        "- [Tytuł s1](https://www.youtube.com/watch?v=s1) — IndyDevDan · Nic nowego.",
        "- [Tytuł s2](https://www.youtube.com/watch?v=s2) — IndyDevDan · Reklama.",
        "",
        "## ⚠️ Bez transkryptu",
        "",
        "- [Bez napisów](https://www.youtube.com/watch?v=n1)",
        "",
      ].join("\n"),
    );
  });
});

describe("renderDigest edges", () => {
  const one = (e: DigestEntry) => renderDigest({ week: 46, buildDate: BUILD, entries: [e], labels, sources: [] }).text;

  it("omits empty sections", () => {
    expect(one(full("w1", "watch"))).not.toMatch(/Blogi|Przejrzeć|Pomiń|Bez transkryptu/);
  });
  it("omits Nowe and Fragmenty lines when empty", () => {
    const t = one(entry("w1", {}, { whats_new: [], highlights: [] }));
    expect(t).not.toContain("**Nowe:**");
    expect(t).not.toContain("**Fragmenty:**");
    expect(t).toContain("**TL;DR** Krótko");
    expect(t).toContain("**Dla kogo:**");
  });
  it("omits the duration when null and rounds minutes", () => {
    expect(one(entry("w1", { durationSec: null }))).toContain("\n\nIndyDevDan · 2026-11-05\n\n");
    expect(one(entry("w1", { durationSec: 29 }))).toContain("IndyDevDan · 1 min · ");
    expect(one(entry("w1", { durationSec: 1499 }))).toContain("IndyDevDan · 25 min · ");
  });
  it("strips one leading @ and falls back to the raw id", () => {
    expect(one(entry("w1"))).toContain("\n\nIndyDevDan · ");
    expect(one(entry("w1", { sourceId: "UCzzz" }))).toContain("\n\nUCzzz · ");
  });
  it("escapes brackets and backslashes and keeps the title on one line", () => {
    const t = one(entry("w1", { title: "A [b]\\c\nd" }));
    expect(t).toContain("### [A \\[b\\]\\\\c d](https://www.youtube.com/watch?v=w1)\n");
  });
  it("renders an unreadable summary as a link line under its verdict section", () => {
    const e = entry("w1", { summary: { ok: false, reason: "bad" }, verdict: "skim" });
    const r = renderDigest({ week: 46, buildDate: BUILD, entries: [e], labels, sources: [] });
    expect(r.text).toContain("## 👀 Przejrzeć\n\n- [Tytuł w1](https://www.youtube.com/watch?v=w1) — IndyDevDan · streszczenie nieczytelne\n");
    expect(r.counts).toMatchObject({ skim: 0, unreadable: 1 });
  });
  it("never counts an unreadable entry as warto obejrzeć, whatever its column says (OB-339)", () => {
    const bad = entry("w2", { summary: { ok: false, reason: "bad" }, verdict: "watch" });
    const r = renderDigest({ week: 46, buildDate: BUILD, entries: [full("w1", "watch"), bad], labels, sources: [] });
    expect(r.text).toContain("1 nowych · 1 warto obejrzeć · 0 przejrzeć · 0 pomiń\n");
    expect(r.counts).toMatchObject({ watch: 1, unreadable: 1 });
    expect(r.text).toContain("## 🎯 Warto obejrzeć");
    expect(r.text).toContain("— IndyDevDan · streszczenie nieczytelne");
  });
  it("places an unreadable entry with an unknown or missing column word under Pomiń without throwing (OB-341, verdict-skim-narrowing)", () => {
    const bad = entry("w1", { summary: { ok: false, reason: "bad" }, verdict: "nonsense" as never });
    const r = renderDigest({ week: 46, buildDate: BUILD, entries: [bad], labels, sources: [] });
    expect(r.text).toContain("## ⏭ Pomiń\n\n- [Tytuł w1]");
    const none = entry("w2", { summary: { ok: false, reason: "bad" }, verdict: null });
    expect(renderDigest({ week: 46, buildDate: BUILD, entries: [none], labels, sources: [] }).text).toContain("## ⏭ Pomiń\n\n- [Tytuł w2]");
    expect(r.counts).toMatchObject({ skim: 0, unreadable: 1 });
  });
  it("lists every unreadable entry with its id and reason (OB-336)", () => {
    const v = entry("w1", { summary: { ok: false, reason: "at tags.0: bad" }, verdict: "skim" });
    const p = entry("p1", { section: "post", summary: { ok: false, reason: "at tldr: bad" }, verdict: "watch" });
    const ok = full("w2", "skip");
    const r = renderDigest({ week: 46, buildDate: BUILD, entries: [v, p, ok], labels, sources: [] });
    expect(r.unreadableIds).toEqual([
      { id: "p1", reason: "at tldr: bad" },
      { id: "w1", reason: "at tags.0: bad" },
    ]);
  });
  it("adds the Polish suffix only to an exhausted summary failure under Bez transkryptu", () => {
    const nt = (id: string, summaryFailed: boolean) =>
      entry(id, { section: "no_transcript", summary: null, verdict: null, summaryFailed });
    const r = renderDigest({ week: 46, buildDate: BUILD, entries: [nt("f1", true), nt("t1", false)], labels, sources: [] });
    expect(r.text).toContain(
      "## ⚠️ Bez transkryptu\n\n- [Tytuł f1](https://www.youtube.com/watch?v=f1) — nie udało się streścić\n- [Tytuł t1](https://www.youtube.com/watch?v=t1)\n",
    );
    expect(r.counts.noTranscript).toBe(2);
  });
  it("renders an empty week with the fallback date", () => {
    const r = renderDigest({ week: 46, buildDate: BUILD, entries: [], labels, sources: [] });
    expect(r.text).toBe(
      [
        "# AI Digest — tydzień 46 (9–15 listopada 2026)",
        "",
        "0 nowych · 0 warto obejrzeć · 0 przejrzeć · 0 pomiń",
        "",
        "Brak nowych pozycji od poprzedniego digestu.",
        "",
      ].join("\n"),
    );
  });
  it("does not pad the week and ends with exactly one newline", () => {
    const t = renderDigest({ week: 5, buildDate: BUILD, entries: [full("w1", "watch")], labels, sources: [] }).text;
    expect(t).toContain("tydzień 5 (");
    expect(t.endsWith("\n")).toBe(true);
    expect(t.endsWith("\n\n")).toBe(false);
  });
  it("takes the header range from the ISO week of the build date, not from item dates", () => {
    const old = full("w1", "watch", { publishedAt: "2026-10-20T10:00:00Z" });
    expect(renderDigest({ week: 46, buildDate: BUILD, entries: [old], labels, sources: [] }).text).toContain(
      "# AI Digest — tydzień 46 (9–15 listopada 2026)\n",
    );
    const dec = new Date("2026-12-02T05:00:00Z");
    expect(renderDigest({ week: 49, buildDate: dec, entries: [], labels, sources: [] }).text).toContain("(30 listopada – 6 grudnia 2026)");
  });
  it("puts a rule between a full entry and a line item, so the line never joins the Fragmenty list", () => {
    const bad = (id: string) =>
      entry(id, { summary: { ok: false, reason: "bad" }, verdict: "watch", publishedAt: "2026-11-06T10:00:00Z" });
    const t = renderDigest({ week: 46, buildDate: BUILD, entries: [full("w1", "watch"), bad("u1"), bad("u2")], labels, sources: [] })
      .text;
    expect(t).toContain("- 14:40 — y\n\n---\n\n- [Tytuł u1](https://www.youtube.com/watch?v=u1) — IndyDevDan · streszczenie nieczytelne\n- [Tytuł u2]");
  });
  it("escapes a meta line that would start a list or a heading", () => {
    const t = renderDigest({
      week: 46,
      buildDate: BUILD,
      entries: [entry("w1", { sourceId: "UC2" })],
      labels: new Map([["UC2", "- dash"]]),
      sources: [],
    }).text;
    expect(t).toContain("\n\n\\- dash · 24 min");
  });
});

describe("renderDigest posts", () => {
  const FEED = "https://simonwillison.net/atom/everything/";
  const post = (id: string, v: "watch" | "skim" | "skip", over: Partial<DigestEntry> = {}) =>
    entry(
      id,
      {
        section: "post",
        url: `https://simonwillison.net/${id}`,
        durationSec: null,
        sourceId: FEED,
        textComplete: true,
        ...over,
      },
      { verdict: v },
    );
  const withPosts = (posts: DigestEntry[], videos: DigestEntry[] = []) =>
    renderDigest({ week: 46, buildDate: BUILD, entries: [...videos, ...posts], labels, sources: [] });

  it("renders Blogi after Pomiń and before Bez transkryptu; a skipped post goes to Pomiń", () => {
    const nt = entry("n1", { section: "no_transcript", summary: null, verdict: null });
    const r = withPosts(
      [
        post("p1", "watch", { publishedAt: "2026-11-04T10:00:00Z" }),
        post("p2", "skim", { publishedAt: "2026-11-05T10:00:00Z" }),
        post("p3", "skip", { publishedAt: "2026-11-06T10:00:00Z" }),
      ],
      [full("v1", "skip"), nt],
    );
    const i = (h: string) => r.text.indexOf(h);
    expect(i("## 📝 Blogi")).toBeGreaterThan(i("## ⏭ Pomiń"));
    expect(i("## ⚠️ Bez transkryptu")).toBeGreaterThan(i("## 📝 Blogi"));
    expect(r.text.slice(i("## ⏭ Pomiń"), i("## 📝 Blogi"))).toBe(
      [
        "## ⏭ Pomiń",
        "",
        "- [Tytuł v1](https://www.youtube.com/watch?v=v1) — IndyDevDan · Warto.",
        "- [Tytuł p3](https://simonwillison.net/p3) — simonwillison.net · Warto.",
        "",
        "",
      ].join("\n"),
    );
    expect(r.text.slice(i("## 📝 Blogi"), i("## ⚠️ Bez transkryptu"))).toBe(
      [
        "## 📝 Blogi",
        "",
        "### [Tytuł p1](https://simonwillison.net/p1)",
        "",
        "simonwillison.net · 2026-11-04 · warto przeczytać",
        "",
        "**TL;DR** Krótko o agentach.",
        "",
        "**Nowe:**",
        "",
        "- a",
        "- b",
        "",
        "**Dla kogo:** Dla devów.",
        "",
        "---",
        "",
        "### [Tytuł p2](https://simonwillison.net/p2)",
        "",
        "simonwillison.net · 2026-11-05 · przejrzeć",
        "",
        "**TL;DR** Krótko o agentach.",
        "",
        "**Dla kogo:** Dla devów.",
        "",
        "",
      ].join("\n"),
    );
    expect(r.text).not.toContain("Fragmenty:**\n\n- 03:12 — x\n- 14:40 — y\n\n## ⚠️");
  });

  it("adds the blog count to the header only when posts are listed, and keeps video counts video-only", () => {
    const r = withPosts([post("p1", "watch"), post("p2", "skip")], [full("v1", "watch")]);
    expect(r.text).toContain("1 nowych · 1 warto obejrzeć · 0 przejrzeć · 0 pomiń · blogi: 2\n");
    expect(r.counts).toMatchObject({ watch: 1, skim: 0, skip: 0, posts: 2 });
    const v = renderDigest({ week: 46, buildDate: BUILD, entries: [full("v1", "watch")], labels, sources: [] });
    expect(v.text).not.toContain("blogi");
    expect(v.text).not.toContain("📝");
  });

  it("counts posts by verdict, readable only", () => {
    const r = withPosts([
      post("p1", "watch"),
      post("p2", "skim"),
      post("p3", "skim"),
      post("p4", "skip"),
      post("p5", "watch", { summary: { ok: false, reason: "bad" } }),
    ]);
    expect(r.counts).toMatchObject({ postWatch: 1, postSkim: 2, postSkip: 1, unreadable: 1, posts: 5 });
  });
  it("marks a partial post, lists a failed one and counts an unreadable one", () => {
    const r = withPosts([
      post("p1", "watch", { textComplete: false }),
      post("p2", "skip", { textComplete: false }),
      post("p3", "skim", { summary: null, verdict: null, summaryFailed: true }),
      post("p4", "skim", { summary: { ok: false, reason: "bad" } }),
    ]);
    expect(r.text).toContain("\n\nsimonwillison.net · 2026-11-05 · warto przeczytać · tylko fragment wpisu\n\n");
    expect(r.text).toContain("## ⏭ Pomiń\n\n- [Tytuł p2](https://simonwillison.net/p2) — simonwillison.net · Warto. · tylko fragment wpisu\n");
    expect(r.text).toContain(
      "**Dla kogo:** Dla devów.\n\n---\n\n- [Tytuł p4](https://simonwillison.net/p4) — simonwillison.net · streszczenie nieczytelne\n" +
        "- [Tytuł p3](https://simonwillison.net/p3) — simonwillison.net — nie udało się streścić\n",
    );
    expect(r.counts.unreadable).toBe(1);
    expect(r.counts.posts).toBe(4);
  });

  it("a posts-only week is not empty and its date range includes the posts", () => {
    const r = withPosts([post("p1", "watch", { publishedAt: "2026-11-03T10:00:00Z" })]);
    expect(r.text).not.toContain("Brak nowych pozycji");
    expect(r.text).toContain("# AI Digest — tydzień 46 (9–15 listopada 2026)");
    expect(r.text).toContain("## 📝 Blogi\n\n### [Tytuł p1]");
    expect(r.text).toContain("0 nowych · 0 warto obejrzeć · 0 przejrzeć · 0 pomiń · blogi: 1");
  });
});

describe("renderDigest: sources with errors", () => {
  const src = (over: Partial<FailingSource> = {}): FailingSource => ({
    source: "@IndyDevDan",
    kind: "youtube",
    problem: "failed",
    since: "2026-11-07T04:00:00.000Z",
    ...over,
  });
  const blog = src({ source: "https://www.latent.space/feed", kind: "blog", problem: "empty" });
  const nt: DigestEntry = {
    id: "n1",
    title: "Bez napisów",
    url: "https://www.youtube.com/watch?v=n1",
    publishedAt: "2026-11-09T10:00:00Z",
    durationSec: null,
    sourceId: "UC1",
    section: "no_transcript",
    verdict: null,
    summary: null,
    summaryFailed: false,
    textComplete: null,
  };
  const render = (entries: DigestEntry[], sources: FailingSource[]) =>
    renderDigest({ week: 46, buildDate: BUILD, entries, labels, sources }).text;

  it("lists failed and empty sources in the last section, after Bez transkryptu", () => {
    const t = render([nt], [src(), blog]);
    expect(t.endsWith(
      "## ⚠️ Bez transkryptu\n\n- [Bez napisów](https://www.youtube.com/watch?v=n1)\n\n" +
        "## ⚠️ Źródła z błędami\n\n" +
        "- IndyDevDan (YouTube) — błąd pobierania od 2026-11-07\n" +
        "- latent.space (blog) — pusty feed od 2026-11-07\n",
    )).toBe(true);
  });

  it("renders the section in a week with no items, and none for an empty list", () => {
    const t = render([], [src()]);
    expect(t).toContain("Brak nowych pozycji");
    expect(t).toContain("## ⚠️ Źródła z błędami\n\n- IndyDevDan (YouTube) — błąd pobierania od 2026-11-07\n");
    expect(render([], [])).not.toContain("Źródła z błędami");
  });

  it("leaves every other line untouched, summary line included", () => {
    const base = render([full("w1", "watch")], []);
    const withSources = render([full("w1", "watch")], [src()]);
    expect(withSources.startsWith(base.trimEnd())).toBe(true);
    expect(withSources.split("\n")[2]).toBe("1 nowych · 1 warto obejrzeć · 0 przejrzeć · 0 pomiń");
  });
});

describe("renderDigest automatic pick", () => {
  const FEED = "https://simonwillison.net/atom/everything/";
  const skipV = (id: string, s: Partial<Summary> = {}, over: Partial<DigestEntry> = {}) =>
    entry(id, over, { verdict: "skip", verdict_reason: `Powód ${id}.`, ...s });
  const skipP = (id: string, s: Partial<Summary> = {}, over: Partial<DigestEntry> = {}) =>
    skipV(id, s, { section: "post", url: `https://simonwillison.net/${id}`, durationSec: null, sourceId: FEED, textComplete: true, ...over });
  const r = (entries: DigestEntry[]) => renderDigest({ week: 46, buildDate: BUILD, entries, labels, sources: [] });
  const MARK = "## ⭐ Wybór automatyczny";
  const LINE = "W tym tygodniu żadna pozycja nie przeszła progu „przejrzeć”; tę wybrano automatycznie jako najlepszą z „Pomiń”.";

  it("renders the pick first, as a full entry, removed from Pomiń", () => {
    const out = r([skipV("a"), skipV("b", { whats_new: ["x", "y", "z"] })]);
    expect(out.counts.autoPick).toBe(1);
    const t = out.text;
    expect(t.indexOf(MARK)).toBeGreaterThan(-1);
    expect(t.indexOf(MARK)).toBeLessThan(t.indexOf("## ⏭ Pomiń"));
    expect(t).toContain(`${MARK}\n\n${LINE}\n\n### [Tytuł b](https://www.youtube.com/watch?v=b)`);
    expect(t).toContain("**Nowe:**");
    expect(t).toContain("**Fragmenty:**");
    const skipSection = t.slice(t.indexOf("## ⏭ Pomiń"));
    expect(skipSection).toContain("Tytuł a");
    expect(skipSection).not.toContain("Tytuł b");
  });

  it("appends the suffix to the summary line, leaves a picked video out of „pomiń”, counts stay stored verdicts", () => {
    const plain = r([skipV("a"), skipV("b")]);
    expect(plain.text).toContain("2 nowych · 0 warto obejrzeć · 0 przejrzeć · 1 pomiń · wybór automatyczny: 1\n");
    expect(plain.counts).toMatchObject({ watch: 0, skim: 0, skip: 2, autoPick: 1 });
    const blog = r([skipV("a"), skipP("p")]);
    expect(blog.text).toContain("1 nowych · 0 warto obejrzeć · 0 przejrzeć · 0 pomiń · blogi: 1 · wybór automatyczny: 1\n");
    expect(blog.counts).toMatchObject({ skip: 1, postSkip: 1, autoPick: 1 });
  });

  it("a picked post keeps its partial note but not the pomiń verdict word", () => {
    const out = r([skipP("p", { whats_new: ["a", "b", "c"] }, { textComplete: false })]);
    expect(out.counts.autoPick).toBe(1);
    const meta = out.text.split("\n").find((l) => l.includes("tylko fragment wpisu"))!;
    expect(meta).not.toContain("pomiń");
    expect(out.text.split("\n")[2]).toBe("0 nowych · 0 warto obejrzeć · 0 przejrzeć · 0 pomiń · blogi: 1 · wybór automatyczny: 1");
    expect(out.text).not.toContain("## ⏭ Pomiń");
  });

  it.each([
    ["watch video", full("w", "watch")],
    ["skim video", full("k", "skim")],
  ])("no pick and unchanged output when a %s exists", (_n, other) => {
    const withOther = r([skipV("a"), other]);
    expect(withOther.counts.autoPick).toBe(0);
    expect(withOther.text).not.toContain(MARK);
    expect(withOther.text).not.toContain("wybór automatyczny");
  });

  it("no pick for an empty week or one with only no-transcript items", () => {
    expect(r([]).counts.autoPick).toBe(0);
    expect(r([]).text).not.toContain(MARK);
    const nt: DigestEntry = { ...skipV("n"), section: "no_transcript", verdict: null, summary: null };
    expect(r([nt]).counts.autoPick).toBe(0);
    expect(r([nt]).text).not.toContain("wybór automatyczny");
  });

  it("a rebuild with a better skip item changes the pick; a watch item removes it", () => {
    const base = [skipV("a", { whats_new: ["x"] })];
    expect(r(base).text).toContain("### [Tytuł a]");
    expect(r(base).text.split(MARK)[1]).toContain("Tytuł a");
    const better = [...base, skipV("b", { whats_new: ["x", "y"] })];
    expect(r(better).text.split("## ⏭ Pomiń")[0]).toContain("Tytuł b");
    const withWatch = [...better, full("w", "watch")];
    expect(r(withWatch).counts.autoPick).toBe(0);
    expect(r(withWatch).text).not.toContain(MARK);
  });
});

describe("edition header", () => {
  const base = { week: 49, buildDate: new Date("2026-12-04T05:00:00Z"), entries: [], labels, sources: [] };
  const head = (text: string) => text.split("\n")[0];
  it("names the slot and the span since the previous edition", () => {
    const since = new Date("2026-12-01T05:00:00Z");
    expect(head(renderDigest({ ...base, edition: { slot: 5, since } }).text)).toBe("# AI Digest — tydzień 49 · piątek (1–4 grudnia 2026)");
    expect(head(renderDigest({ ...base, edition: { slot: 2, since: null } }).text)).toBe("# AI Digest — tydzień 49 · wtorek (30 listopada – 6 grudnia 2026)");
  });
  it("without the edition model the header is today's", () => {
    expect(head(renderDigest(base).text)).toBe("# AI Digest — tydzień 49 (30 listopada – 6 grudnia 2026)");
  });
});

describe("a by-id summary of an exhausted no_transcript claim (digest-email-delivery #1)", () => {
  it("keeps the suffix because the store keeps summaryFailed", () => {
    const e = entry("n1", { section: "no_transcript", summary: null, verdict: null, summaryFailed: true });
    expect(renderDigest({ week: 46, buildDate: BUILD, entries: [e], labels, sources: [] }).text).toContain("— nie udało się streścić");
  });
});
