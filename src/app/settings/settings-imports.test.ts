// The settings page, its client leaves and its Server Actions must not pull a module that reads a file through
// `import.meta` into a page bundle (research R3 / plan F9): `pnpm build` alone stays green with it, so this is the guard.
// Only the route `src/app/api/settings/preview/route.ts` may reach the preview operation.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve("src");
const SETTINGS = join(SRC, "app", "settings");
const FORBIDDEN = ["core/summarise/input.ts", "core/settings/preview.ts", "core/chat/turn.ts", "core/chat/share.ts"];

function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return pageFiles(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

export function specifiers(file: string): string[] {
  const text = readFileSync(file, "utf8");
  const out: string[] = [];
  for (const m of text.matchAll(
    /(?:import|export)\s(?!type\s)[^"';]*?from\s*["']([^"']+)["']|import\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g,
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

/** Every file reachable from the roots through local value imports, as paths relative to `src`. */
export function reachable(roots: string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const spec of specifiers(file)) {
      const next = resolveLocal(file, spec);
      if (next) queue.push(next);
    }
  }
  return new Set([...seen].map((f) => relative(SRC, f)));
}

const isClient = (file: string) => /^\s*["']use client["']/.test(readFileSync(file, "utf8"));

describe("settings imports", () => {
  const roots = pageFiles(SETTINGS);

  it("the page, the client leaves and the actions reach no import.meta prompt reader or chat turn", () => {
    expect(roots.length).toBeGreaterThan(5);
    const graph = reachable(roots);
    expect([...graph].filter((f) => FORBIDDEN.includes(f))).toEqual([]);
  });

  it("the guard sees a forbidden module when one is imported (the walk follows imports through other files)", () => {
    const actions = join(SETTINGS, "actions.ts");
    expect(reachable([actions]).has("core/settings/operations.ts")).toBe(true);
    // the preview route does reach the operation, so a walk from it must find it
    expect(
      reachable([join(SRC, "app", "api", "settings", "preview", "route.ts")]).has("core/settings/preview.ts"),
    ).toBe(true);
  });

  it("the recipients leaf is a client file that imports no engine module and no test-mail operation", () => {
    const leaf = join(SETTINGS, "recipients-form.tsx");
    expect(isClient(leaf)).toBe(true);
    expect(specifiers(leaf).some((s) => /core|test-mail/.test(s))).toBe(false);
  });

  it("no client file imports the engine", () => {
    const clients = roots.filter(isClient);
    expect(clients.length).toBeGreaterThan(4);
    const bad = clients.flatMap((f) =>
      specifiers(f).flatMap((s) => {
        const next = resolveLocal(f, s);
        return next && relative(SRC, next).startsWith("core/") ? [`${relative(SRC, f)}: ${s}`] : [];
      }),
    );
    expect(bad).toEqual([]);
  });
});
