// The landing is public: its module graph, followed through components, must reach no engine, session, logout or
// database code (plan review F1: a denylist on direct specifiers misses a component that imports src/core).
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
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
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.css`,
    join(base, "index.ts"),
    join(base, "index.tsx"),
  ];
  for (const c of candidates) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

function inside(dir: string, file: string): boolean {
  const rel = relative(dir, file);
  return rel !== "" && !rel.startsWith("..") && !rel.startsWith("/");
}

/**
 * Every violation as `file: specifier`, following local imports transitively. A file inside `landingDir` may import
 * only `ALLOWED` packages/components and relative files that resolve inside `landingDir`; anything else is a hit.
 */
export function violations(roots: string[], landingDir: string = LANDING): string[] {
  const bad: string[] = [];
  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const rel = relative(SRC, file);
    if (!inside(landingDir, file)) {
      if (rel.startsWith("core/") || rel.startsWith("app/")) {
        bad.push(`${rel}: reached from the landing`);
        continue;
      }
    }
    if (/\.css$/.test(file)) continue;
    for (const spec of specifiers(file)) {
      const next = resolveLocal(file, spec);
      const local = spec.startsWith(".") && next !== null && inside(landingDir, next);
      if (inside(landingDir, file) && !local && !ALLOWED.has(spec)) bad.push(`${rel}: ${spec}`);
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

  describe("over fixture files", () => {
    function fixture(files: Record<string, string>): { dir: string; roots: string[] } {
      const dir = mkdtempSync(join(tmpdir(), "landing-fixture-"));
      for (const [name, text] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, name)), { recursive: true });
        writeFileSync(join(dir, name), text);
      }
      const roots = Object.keys(files)
        .filter((n) => /\.tsx?$/.test(n))
        .map((n) => join(dir, n));
      return { dir, roots };
    }

    it("lets landing files import siblings and their stylesheet", () => {
      const { dir, roots } = fixture({
        "a.tsx": 'import { B } from "./b";\nimport "./x.css";\nexport const A = B;\n',
        "b.tsx": "export const B = 1;\n",
        "x.css": ".signal-landing { color: var(--accent); }\n",
      });
      try {
        expect(violations(roots, dir)).toEqual([]);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it("refuses an engine import and a relative path leaving the landing", () => {
      const { dir, roots } = fixture({
        "a.tsx":
          'import { gate } from "@/core/portal/gate";\nimport { s } from "../session";\nexport const A = [gate, s];\n',
      });
      try {
        const bad = violations(roots, dir);
        expect(bad.some((b) => b.includes("@/core/portal/gate"))).toBe(true);
        expect(bad.some((b) => b.includes("../session"))).toBe(true);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it("follows a sibling that itself imports engine code", () => {
      const { dir, roots } = fixture({
        "a.tsx": 'import { B } from "./b";\nexport const A = B;\n',
        "b.tsx": 'import { gate } from "@/core/portal/gate";\nexport const B = gate;\n',
      });
      try {
        expect(violations(roots, dir).some((b) => b.includes("@/core/portal/gate"))).toBe(true);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  });
});
