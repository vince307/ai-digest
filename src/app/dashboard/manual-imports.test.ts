// The manual section's client leaf and its copy module are server-agnostic: no value import from them reaches
// `src/core/**` (the engine runs on the server only). The Server Action file is the boundary and imports the core.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve("src");
const FILES = ["app/dashboard/manual-run.tsx", "app/dashboard/manual-copy.ts"];

function valueSpecs(text: string): string[] {
  return [
    ...text.matchAll(/(?:import|export)\s(?!type\s)[^"';]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']/g),
  ].map((m) => (m[1] ?? m[2])!);
}
function local(from: string, spec: string): string | null {
  const base = spec.startsWith("@/")
    ? join(SRC, spec.slice(2))
    : spec.startsWith(".")
      ? resolve(dirname(from), spec)
      : null;
  if (base === null) return null;
  return [base, `${base}.ts`, `${base}.tsx`].find((c) => existsSync(c) && /\.tsx?$/.test(c)) ?? null;
}

describe("manual section imports", () => {
  it("no value import of the leaf or the copy module reaches src/core", () => {
    const bad = FILES.flatMap((f) =>
      valueSpecs(readFileSync(join(SRC, f), "utf8")).flatMap((s) => {
        const n = local(join(SRC, f), s);
        const viaDeploy = s.includes("deploy/");
        return (n && relative(SRC, n).startsWith("core/")) || viaDeploy ? [`${f}: ${s}`] : [];
      }),
    );
    expect(bad).toEqual([]);
  });

  it("the walk sees a value import (the leaf imports its Server Action)", () => {
    const specs = valueSpecs(readFileSync(join(SRC, FILES[0]!), "utf8"));
    expect(specs).toContain("./manual-actions");
  });
});
