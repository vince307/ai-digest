import { describe, expect, it } from "vitest";
import { summarySchema } from "./schema";
import { z } from "zod";

const valid = () => ({
  tldr: "Krótko o nowym narzędziu.",
  whats_new: ["Nowa funkcja A"],
  for_whom: "Dla osób piszących w Claude Code",
  verdict: "watch",
  verdict_reason: "Konkretny przykład z agentami.",
  highlights: [{ t: "07:41", note: "Demo subagentów" }],
  tags: ["claude-code"],
});

describe("summarySchema", () => {
  it("parses a full valid summary", () => {
    expect(summarySchema.safeParse(valid()).success).toBe(true);
  });

  it("rejects a verdict outside watch|skim|skip", () => {
    expect(summarySchema.safeParse({ ...valid(), verdict: "maybe" }).success).toBe(false);
    for (const v of ["watch", "skim", "skip"]) {
      expect(summarySchema.safeParse({ ...valid(), verdict: v }).success).toBe(true);
    }
  });

  it("rejects empty tldr, verdict_reason and for_whom", () => {
    for (const k of ["tldr", "verdict_reason", "for_whom"]) {
      expect(summarySchema.safeParse({ ...valid(), [k]: "" }).success).toBe(false);
    }
  });

  it("enforces list limits", () => {
    expect(summarySchema.safeParse({ ...valid(), whats_new: Array(6).fill("x") }).success).toBe(true);
    expect(summarySchema.safeParse({ ...valid(), whats_new: Array(7).fill("x") }).success).toBe(false);
    const h = { t: "00:10", note: "n" };
    expect(summarySchema.safeParse({ ...valid(), highlights: Array(5).fill(h) }).success).toBe(true);
    expect(summarySchema.safeParse({ ...valid(), highlights: Array(6).fill(h) }).success).toBe(false);
    expect(summarySchema.safeParse({ ...valid(), tags: Array(8).fill("t") }).success).toBe(true);
    expect(summarySchema.safeParse({ ...valid(), tags: Array(9).fill("t") }).success).toBe(false);
  });

  it("accepts mm:ss and h:mm:ss timestamps and rejects malformed ones", () => {
    const withT = (t: string) => summarySchema.safeParse({ ...valid(), highlights: [{ t, note: "n" }] }).success;
    expect(withT("07:41")).toBe(true);
    expect(withT("1:02:03")).toBe(true);
    expect(withT("7:41")).toBe(false);
    expect(withT("07:4")).toBe(false);
    expect(withT("abc")).toBe(false);
  });

  it("allows empty highlights", () => {
    expect(summarySchema.safeParse({ ...valid(), highlights: [] }).success).toBe(true);
  });

  it("strips unknown keys", () => {
    const r = summarySchema.parse({ ...valid(), extra: 1 });
    expect(r).not.toHaveProperty("extra");
  });

  it("emits a JSON schema object with all seven properties required", () => {
    const js = z.toJSONSchema(summarySchema) as { type: string; properties: object; required: string[] };
    expect(js.type).toBe("object");
    const keys = ["tldr", "whats_new", "for_whom", "verdict", "verdict_reason", "highlights", "tags"];
    expect(Object.keys(js.properties).sort()).toEqual([...keys].sort());
    expect([...js.required].sort()).toEqual([...keys].sort());
  });
});
