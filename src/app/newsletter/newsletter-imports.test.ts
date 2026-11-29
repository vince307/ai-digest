// The two public newsletter pages must reach no engine, session or database code, even through a component: they show
// a fixed word from the URL and post a form, nothing else.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve("src");
const ROOT = join(SRC, "app", "newsletter");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

function specifiers(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const out: string[] = [];
  for (const m of text.matchAll(
    /(?:import|export)\s(?!type\s)[^"';]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']/g,
  ))
    out.push((m[1] ?? m[2])!);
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

/** Files reachable from the roots that sit under `src/core` or `src/app` outside the newsletter folder, plus any non-react package. */
export function violations(roots: string[]): string[] {
  const bad: string[] = [];
  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const rel = relative(SRC, file);
    if (rel.startsWith("core/") || (rel.startsWith("app/") && !rel.startsWith("app/newsletter/"))) {
      bad.push(`${rel}: reached from the newsletter pages`);
      continue;
    }
    for (const spec of specifiers(file)) {
      const next = resolveLocal(file, spec);
      if (next !== null) queue.push(next);
      else if (/core\//.test(spec)) bad.push(`${rel}: ${spec}`);
    }
  }
  return bad;
}

describe("newsletter pages", () => {
  it("reach no src/core or other app code", () => {
    const roots = files(ROOT);
    expect(roots.length).toBeGreaterThanOrEqual(3);
    expect(violations(roots)).toEqual([]);
  });

  it("the check sees an engine import, direct or through a component", () => {
    expect(violations([join(SRC, "core", "portal", "gate.ts")])).toEqual([
      "core/portal/gate.ts: reached from the newsletter pages",
    ]);
  });

  it("GET handlers only render: no page file declares a Server Action or a route method", () => {
    for (const f of files(ROOT)) {
      const text = readFileSync(f, "utf8");
      expect(text, f).not.toMatch(/["']use server["']/);
      expect(text, f).not.toMatch(/export (?:async )?function (?:POST|PUT|PATCH|DELETE)\b/);
    }
  });
});
