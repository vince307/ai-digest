// The landing is public: its module graph, followed through components, must reach no engine, session, logout or
// database code (plan review F1: a denylist on direct specifiers misses a component that imports src/core).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve("src");
const LANDING = join(SRC, "app", "landing");
const ALLOWED = new Set([
  "next/link",
  "next",
  "react",
  "@/components/ui/button",
  "@/components/reading-desk/brand-mark",
  "@/components/reading-desk/primitives",
]);

function landingFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return landingFiles(p);
    return /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [p] : [];
  });
}

function specifiers(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const out: string[] = [];
  for (const m of text.matchAll(
    /(?:import|export)\s[^"';]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g,
  )) {
    out.push((m[1] ?? m[2] ?? m[3])!);
  }
  return out;
}

function resolveLocal(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** Every violation as `file: specifier`, following local imports transitively. */
export function violations(roots: string[]): string[] {
  const bad: string[] = [];
  const seen = new Set<string>();
  const queue = [...roots];
  const rootSet = new Set(roots);
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const rel = relative(SRC, file);
    if (!file.startsWith(LANDING) && (rel.startsWith("core/") || rel.startsWith("app/"))) {
      bad.push(`${rel}: reached from the landing`);
      continue;
    }
    for (const spec of specifiers(file)) {
      if (rootSet.has(file) && !ALLOWED.has(spec)) bad.push(`${rel}: ${spec}`);
      const next = resolveLocal(file, spec);
      if (next) queue.push(next);
    }
  }
  return bad;
}

describe("landing imports", () => {
  it("reaches no engine, session, logout or other app code, even through a component", () => {
    const roots = landingFiles(LANDING);
    expect(roots.length).toBeGreaterThan(0);
    expect(violations(roots)).toEqual([]);
  });
});
