// The usage surfaces (chat meter, dashboard card, settings pool form) are server-rendered or client leaves over props:
// no client file may import `src/core/**` (the engine runs on the server only), and none of them may reach a module
// that reads a file through `import.meta` (the chat turn, the share generation, the preview).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve("src");
const CLIENT_LEAVES = [
  "app/items/[id]/chat/usage-meter.tsx",
  "app/items/[id]/chat/chat-pane.tsx",
  "app/settings/pool-form.tsx",
  "lib/usage-format.ts",
];
const SERVER_SURFACES = [
  "app/dashboard/usage-card.tsx",
  "app/settings/pool-form.tsx",
  "app/items/[id]/chat/usage-meter.tsx",
];
const FORBIDDEN = ["core/summarise/input.ts", "core/settings/preview.ts", "core/chat/turn.ts", "core/chat/share.ts"];

function specs(file: string): string[] {
  const text = readFileSync(file, "utf8");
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
function reach(roots: string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...roots];
  while (queue.length) {
    const f = queue.pop()!;
    if (seen.has(f)) continue;
    seen.add(f);
    for (const s of specs(f)) {
      const n = local(f, s);
      if (n) queue.push(n);
    }
  }
  return new Set([...seen].map((f) => relative(SRC, f)));
}

describe("usage surfaces imports", () => {
  it("no client leaf imports src/core directly", () => {
    const bad = CLIENT_LEAVES.flatMap((f) =>
      specs(join(SRC, f)).flatMap((s) => {
        const n = local(join(SRC, f), s);
        return n && relative(SRC, n).startsWith("core/") ? [`${f}: ${s}`] : [];
      }),
    );
    expect(bad).toEqual([]);
  });

  it("the meter and the formatter reach no engine module at all (the transitive walk stays in app, components and lib)", () => {
    const graph = [...reach(["app/items/[id]/chat/usage-meter.tsx", "lib/usage-format.ts"].map((f) => join(SRC, f)))];
    expect(graph.filter((f) => f.startsWith("core/"))).toEqual([]);
  });

  it("the surfaces reach no import.meta prompt reader or chat turn", () => {
    const graph = reach(SERVER_SURFACES.map((f) => join(SRC, f)));
    expect([...graph].filter((f) => FORBIDDEN.includes(f))).toEqual([]);
    // the walk does see the engine from a surface that imports it (the card types come from core/status/usage and core/status/plan)
    expect(reach([join(SRC, "app/dashboard/usage-card.tsx")]).size).toBeGreaterThan(1);
  });
});
