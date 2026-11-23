// Guards the engine image against an omission: every entry of src/ must reach the `portal-build` stage (a missing
// optional Next convention file such as instrumentation-client.ts silently drops a feature from the bundle), and the
// release-identity build arg keeps its contract (portal-error-alarms, OB-236).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const dockerfile = readFileSync(join(ROOT, "Dockerfile"), "utf8");

// Entries of src/ the portal-build stage may leave out; each needs a reason. Empty on purpose.
const NOT_COPIED: Record<string, string> = {};

function stageLines(name: string): string[] {
  const lines = dockerfile.split("\n");
  const start = lines.findIndex((l) => new RegExp(`^FROM\\s+.*\\s+AS\\s+${name}\\s*$`).test(l));
  if (start < 0) throw new Error(`stage ${name} not found`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^FROM\s/.test(l));
  return end < 0 ? rest : rest.slice(0, end);
}

const build = stageLines("portal-build");
const runtime = stageLines("runtime");

function copiedSources(lines: string[]): string[] {
  return lines
    .map((l) => l.match(/^COPY\s+(?!--from)(\S+)\s+\S+/)?.[1])
    .filter((s): s is string => typeof s === "string");
}

function covers(source: string, entry: string): boolean {
  const s = source.replace(/\/+$/, "");
  const e = `src/${entry}`;
  return s === "src" || s === e || e.startsWith(`${s}/`);
}

describe("Dockerfile portal-build copies", () => {
  it("covers every entry of src/", () => {
    const sources = copiedSources(build).filter((s) => s === "src" || s.startsWith("src/"));
    const missing = readdirSync(join(ROOT, "src")).filter(
      (entry) => !(entry in NOT_COPIED) && !sources.some((s) => covers(s, entry)),
    );
    expect(missing).toEqual([]);
  });

  it("copies src as a whole, so the next entry cannot be forgotten", () => {
    expect(copiedSources(build)).toContain("src");
  });

  it("no .dockerignore line excludes src or a path under it", () => {
    const lines = readFileSync(join(ROOT, ".dockerignore"), "utf8")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l !== "" && !l.startsWith("#") && !l.startsWith("!"));
    const hits = lines.filter((l) => /^\/?(\*\*\/)?src(\/|$)/.test(l));
    expect(hits).toEqual([]);
  });
});

describe("Dockerfile build-arg contract", () => {
  const idx = (lines: string[], re: RegExp) => lines.findIndex((l) => re.test(l));

  it("portal-build: empty-default ARG and the client ENV sit right before next build", () => {
    const arg = idx(build, /^ARG AI_DIGEST_BUILD_SHA=""\s*$/);
    const env = idx(build, /^ENV NEXT_PUBLIC_AI_DIGEST_BUILD=\$\{?AI_DIGEST_BUILD_SHA\}?\s*$/);
    const next = idx(build, /^RUN pnpm exec next build\s*$/);
    expect(arg).toBeGreaterThan(-1);
    expect(env).toBeGreaterThan(arg);
    expect(next).toBeGreaterThan(env);
    const between = build.slice(env + 1, next).filter((l) => l.trim() !== "" && !l.trim().startsWith("#"));
    expect(between).toEqual([]);
    // the install layer stays cached: the arg comes after the dependency install
    expect(arg).toBeGreaterThan(idx(build, /^RUN pnpm install /));
  });

  it("runtime: ARG and the server ENV come after the last COPY", () => {
    const lastCopy = runtime.reduce((acc, l, i) => (/^COPY\s/.test(l) ? i : acc), -1);
    const arg = idx(runtime, /^ARG AI_DIGEST_BUILD_SHA=""\s*$/);
    const env = idx(runtime, /^ENV AI_DIGEST_BUILD_SHA=\$\{?AI_DIGEST_BUILD_SHA\}?\s*$/);
    expect(arg).toBeGreaterThan(lastCopy);
    expect(env).toBeGreaterThan(arg);
  });

  it("the build id is not an ENV of the runtime in any other spelling", () => {
    expect(runtime.join("\n")).not.toContain("NEXT_PUBLIC_AI_DIGEST_BUILD");
  });
});
