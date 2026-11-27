import { describe, expect, it } from "vitest";
import type { DigestEntry } from "../db/digests";
import type { Summary } from "../summarise/schema";
import { autoPick } from "./auto-pick";

function sum(over: Partial<Summary> = {}): Summary {
  return {
    tldr: "Krótko.",
    whats_new: ["a"],
    for_whom: "Dla devów.",
    verdict: "skip",
    verdict_reason: "Nic nowego.",
    highlights: [],
    tags: [],
    ...over,
  };
}

function video(id: string, s: Partial<Summary> = {}, over: Partial<DigestEntry> = {}): DigestEntry {
  return {
    id,
    title: `T ${id}`,
    url: `https://www.youtube.com/watch?v=${id}`,
    publishedAt: "2026-11-05T10:00:00Z",
    durationSec: 600,
    sourceId: "UC1",
    section: "summary",
    verdict: s.verdict ?? "skip",
    summary: { ok: true, summary: sum(s) },
    summaryFailed: false,
    textComplete: null,
    ...over,
  };
}

function post(id: string, s: Partial<Summary> = {}, over: Partial<DigestEntry> = {}): DigestEntry {
  return video(id, s, { section: "post", durationSec: null, sourceId: "https://blog.example/feed", textComplete: true, ...over });
}

const unreadable = (id: string, verdict: "watch" | "skim" | "skip", section: "summary" | "post" = "summary"): DigestEntry => ({
  ...video(id),
  section,
  verdict,
  summary: { ok: false, reason: "bad" },
});

const hl = (n: number) => Array.from({ length: n }, (_, i) => ({ t: `0${i}:00`, note: "x" }));
const wn = (n: number) => Array.from({ length: n }, (_, i) => `n${i}`);

describe("autoPick pool and condition", () => {
  it("picks one of all-skip videos", () => {
    expect(autoPick([video("a"), video("b", { whats_new: wn(3) })])?.id).toBe("b");
  });
  it("picks one of all-skip posts", () => {
    expect(autoPick([post("p1"), post("p2", { whats_new: wn(2) })])?.id).toBe("p2");
  });
  it("uses one pool for videos and posts together", () => {
    expect(autoPick([video("v", { whats_new: wn(1) }), post("p", { whats_new: wn(4) })])?.id).toBe("p");
  });
  it.each([
    ["video watch", video("w", { verdict: "watch" })],
    ["video skim", video("k", { verdict: "skim" })],
    ["post watch", post("pw", { verdict: "watch" })],
    ["post skim", post("pk", { verdict: "skim" })],
  ])("gives no pick when a readable %s exists", (_n, other) => {
    expect(autoPick([video("a"), post("b"), other])).toBeNull();
  });
  it("still picks when only an unreadable watch is present", () => {
    expect(autoPick([unreadable("u", "watch"), video("a")])?.id).toBe("a");
  });
  it("never picks an unreadable skip entry", () => {
    expect(autoPick([unreadable("u", "skip"), video("a")])?.id).toBe("a");
    expect(autoPick([unreadable("u", "skip")])).toBeNull();
  });
  it("gives no pick for an empty week", () => {
    expect(autoPick([])).toBeNull();
  });
  it("gives no pick for no-transcript, summary-failed and unreadable-only weeks", () => {
    const nt: DigestEntry = { ...video("n"), section: "no_transcript", verdict: null, summary: null };
    const failedPost: DigestEntry = { ...post("f"), summary: null };
    expect(autoPick([nt])).toBeNull();
    expect(autoPick([failedPost])).toBeNull();
    expect(autoPick([unreadable("u", "skip", "post")])).toBeNull();
  });
});

describe("autoPick ranking key", () => {
  it("whats_new count decides first", () => {
    expect(autoPick([video("a", { whats_new: wn(2), highlights: hl(5) }), video("b", { whats_new: wn(3) })])?.id).toBe("b");
  });
  it("highlights decide next", () => {
    expect(autoPick([video("a", { highlights: hl(1) }), video("b", { highlights: hl(2) })])?.id).toBe("b");
  });
  it("complete text beats partial", () => {
    const partial = post("a", {}, { textComplete: false, publishedAt: "2026-11-09T10:00:00Z" });
    const complete = post("b", {}, { textComplete: true });
    expect(autoPick([partial, complete])?.id).toBe("b");
  });
  it("a video with null completeness counts as complete", () => {
    const partial = post("a", {}, { textComplete: false });
    expect(autoPick([partial, video("v")])?.id).toBe("v");
  });
  it("newer publishedAt decides next", () => {
    expect(autoPick([video("a"), video("b", {}, { publishedAt: "2026-11-08T10:00:00Z" })])?.id).toBe("b");
  });
  it("id ascending breaks the last tie by code unit", () => {
    expect(autoPick([video("b"), video("B"), video("a")])?.id).toBe("B");
  });
  it("input order does not change the result and the input is not mutated", () => {
    const list = [video("c"), video("a"), video("b", { whats_new: wn(2) }), video("d")];
    const copy = [...list];
    const r1 = autoPick(list)?.id;
    const r2 = autoPick([...list].reverse())?.id;
    expect(r1).toBe("b");
    expect(r2).toBe("b");
    expect(list).toEqual(copy);
  });
});
