import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadSources } from "./sources";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "aidigest-cfg-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const load = (yamlText: string) => {
  const p = join(dir, "sources.yaml");
  writeFileSync(p, yamlText);
  return loadSources(p);
};

const valid = `youtube:
  - handle: "@a"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;

describe("loadSources", () => {
  it("loads the tracked sources.yaml: 7 handles, filters 180 and 10", () => {
    const s = loadSources(resolve(__dirname, "../../../sources.yaml"));
    expect(s.youtube).toHaveLength(7);
    expect(s.filters).toEqual({ min_duration_sec: 180, max_age_days: 10 });
  });

  it("accepts a minimal file and defaults blogs to empty", () => {
    expect(load(valid).blogs).toEqual([]);
  });

  it("names the field when filters is missing", () => {
    expect(() => load(`youtube:\n  - handle: "@a"\n`)).toThrow(/filters/);
  });

  it("names min_duration_sec when it is zero", () => {
    expect(() =>
      load(valid.replace("min_duration_sec: 180", "min_duration_sec: 0")),
    ).toThrow(/min_duration_sec/);
  });

  it("rejects a handle without @ and names it", () => {
    expect(() => load(valid.replace('"@a"', '"a"'))).toThrow(/handle/);
  });

  it("rejects a duplicate handle", () => {
    expect(() =>
      load(valid.replace('  - handle: "@a"', '  - handle: "@a"\n  - handle: "@a"')),
    ).toThrow(/duplicate/i);
  });

  it("rejects an unknown top-level key and names it", () => {
    expect(() => load(valid + "extra: 1\n")).toThrow(/extra/);
  });

  it("rejects a bad blogs url and names the field", () => {
    expect(() => load(valid + 'blogs:\n  - url: "not a url"\n')).toThrow(/url/);
  });
});
