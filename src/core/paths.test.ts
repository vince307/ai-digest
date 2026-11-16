import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolveRoot, resolveSources, sourcesSeedPath, sourcesStorePath } from "./paths";

describe("resolveRoot", () => {
  it("uses AI_DIGEST_ROOT when set", () => {
    expect(resolveRoot({ AI_DIGEST_ROOT: "/srv/digest-root" })).toBe("/srv/digest-root");
  });

  it("trims the override", () => {
    expect(resolveRoot({ AI_DIGEST_ROOT: "  /srv/digest-root \n" })).toBe("/srv/digest-root");
  });

  it("refuses a set but empty or whitespace-only override instead of falling back to the repo root", () => {
    for (const v of ["", "   ", "\n"]) {
      expect(() => resolveRoot({ AI_DIGEST_ROOT: v })).toThrow("AI_DIGEST_ROOT is set but empty");
    }
  });

  it("resolves a relative override against the working directory", () => {
    expect(resolveRoot({ AI_DIGEST_ROOT: "some/rel" })).toBe(resolve(process.cwd(), "some/rel"));
  });

  it("defaults to the repo root, independent of the working directory", () => {
    expect(resolveRoot({})).toBe(resolve(__dirname, "../.."));
    expect(resolveRoot({ AI_DIGEST_ROOT: undefined })).toBe(resolve(__dirname, "../.."));
  });
});

describe("resolveSources", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "aidigest-paths-"));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  it("names the store under data/ and the seed in the root", () => {
    expect(sourcesStorePath("/r")).toBe("/r/data/sources.yaml");
    expect(sourcesSeedPath("/r")).toBe("/r/sources.yaml");
  });

  it("falls back to the root file when the data store is absent", () => {
    writeFileSync(join(root, "sources.yaml"), "x");
    expect(resolveSources(root)).toEqual({ path: join(root, "sources.yaml"), store: "root" });
  });

  it("prefers the data store when it exists", () => {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, "sources.yaml"), "x");
    writeFileSync(join(root, "data", "sources.yaml"), "y");
    expect(resolveSources(root)).toEqual({ path: join(root, "data", "sources.yaml"), store: "data" });
  });

  it.skipIf(process.getuid?.() === 0)("an unreadable data/ keeps the data path (no silent fallback to the root file)", () => {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, "sources.yaml"), "x");
    writeFileSync(join(root, "data", "sources.yaml"), "y");
    chmodSync(join(root, "data"), 0o000);
    try {
      expect(resolveSources(root)).toEqual({ path: join(root, "data", "sources.yaml"), store: "data" });
    } finally {
      chmodSync(join(root, "data"), 0o755);
    }
  });

  it("creates nothing", () => {
    resolveSources(root);
    expect(readdirSync(root)).toEqual([]);
    expect(existsSync(join(root, "data"))).toBe(false);
  });
});
