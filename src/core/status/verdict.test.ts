import { describe, expect, it } from "vitest";
import type { ItemClass } from "../db/digests";
import { digestCounts, itemVerdict, readyEntryVerdict } from "./verdict";

const summary = (verdict: "watch" | "skim" | "skip") => ({
  tldr: "t",
  whats_new: [],
  for_whom: "f",
  verdict,
  verdict_reason: "r",
  highlights: [],
  tags: [],
});
const ready = (cause: "summary" | "transcript" | "summary_failed"): ItemClass => ({
  kind: "ready",
  section: "summary",
  cause,
});

describe("itemVerdict", () => {
  it("gives the summary verdict only for a ready item with a valid summary", () => {
    expect(itemVerdict(ready("summary"), summary("skim"))).toBe("skim");
    expect(itemVerdict(ready("summary"), summary("skip"))).toBe("skip");
  });
  it("gives none for every other state", () => {
    expect(itemVerdict(ready("transcript"), undefined)).toBe("none");
    expect(itemVerdict(ready("summary_failed"), undefined)).toBe("none");
    expect(itemVerdict({ kind: "held", reason: "no_summary" }, undefined)).toBe("none");
    expect(itemVerdict({ kind: "invalid", reason: "x" }, undefined)).toBe("none");
    expect(itemVerdict(ready("summary"), undefined)).toBe("none");
  });
});

describe("digestCounts", () => {
  it("counts verdicts, adds held and no-verdict entries to withoutVerdict", () => {
    const verdicts = { a: "watch", b: "skim", c: "skip", d: "none", e: "watch" } as const;
    const counts = digestCounts(
      {
        ready: (Object.keys(verdicts) as (keyof typeof verdicts)[]).map((id) => ({ id, section: "summary" as const })),
        held: { pending: 1, no_row: 2 },
      },
      (r) => verdicts[r.id as keyof typeof verdicts],
    );
    expect(counts).toEqual({ watch: 2, skim: 1, skip: 1, withoutVerdict: 4, total: 8 });
  });
});

describe("readyEntryVerdict", () => {
  it("takes the stored verdict for a summary or post entry and none for a no-transcript entry or no summary", () => {
    const stored: Record<string, ReturnType<typeof summary>> = {
      v: summary("watch"),
      p: summary("skip"),
      n: summary("skim"),
    };
    const of = (id: string) => stored[id];
    expect(readyEntryVerdict({ id: "v", section: "summary" }, of)).toBe("watch");
    expect(readyEntryVerdict({ id: "p", section: "post" }, of)).toBe("skip");
    expect(readyEntryVerdict({ id: "n", section: "no_transcript" }, of)).toBe("none");
    expect(readyEntryVerdict({ id: "gone", section: "post" }, of)).toBe("none");
  });
});
