import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return files(p);
    return /\.tsx?$/.test(d.name) && !/\.test\.tsx?$/.test(d.name) ? [p] : [];
  });
}

// Matches the plain and the generic form (`useActionState<A, B>(`, possibly across lines) and captures the first argument.
const CALL = /useActionState(?:<[^>]*>)?\(\s*(\S+)/g;

describe("every useActionState in src/app goes through guardAction", () => {
  const calls = files("src/app").flatMap((file) => {
    const text = readFileSync(file, "utf8");
    return [...text.matchAll(CALL)].map((m) => ({ file, first: m[1]! }));
  });

  it("finds the known call sites, generic ones included", () => {
    expect(calls.length).toBeGreaterThanOrEqual(11);
  });

  it("wraps each first argument in guardAction(", () => {
    const bare = calls.filter((c) => !c.first.startsWith("guardAction("));
    expect(bare.map((c) => `${c.file}: ${c.first}`)).toEqual([]);
  });
});
