import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const files = ["./use-answer-follow.ts", "../chat-jump.tsx", "../../../../lib/answer-follow.ts"];

describe("answer-follow client files", () => {
  it.each(files)("%s imports nothing from src/core", (file) => {
    const src = readFileSync(new URL(file, import.meta.url), "utf8");
    expect(src).not.toMatch(/from\s+["'][^"']*(@\/core|\/core)\//);
  });

  it("the hook scrolls instantly and defines no second bottom-distance rule", () => {
    const src = readFileSync(new URL("./use-answer-follow.ts", import.meta.url), "utf8");
    expect(src).toContain('behavior: "instant"');
    expect(src).not.toContain(["smo", "oth"].join(""));
    expect(src).not.toMatch(/scrollHeight\s*-\s*\(/);
  });
});
