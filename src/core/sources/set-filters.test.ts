import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadSources } from "../config/sources";
import { setFiltersEntry } from "../config/write-sources";
import { setFilters, type SourceOpsDeps } from "./operations";

const SOURCES = `# top comment
youtube:
  - handle: "@t3dotgg" # keep me
blogs:
  - url: "https://www.example.com/feed/"
filters:
  min_duration_sec: 180 # shorts out
  max_age_days: 10
`;
let root: string;
const deps = (): SourceOpsDeps => ({ root, env: {}, fetch });

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "set-filters-"));
  writeFileSync(join(root, "sources.yaml"), SOURCES);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("setFiltersEntry", () => {
  it("changes only the two values, keeping comments, order and the other keys", () => {
    const out = setFiltersEntry(SOURCES, { minDurationSec: 300, maxAgeDays: 14 }, "x");
    expect(out).toBe(SOURCES.replace("min_duration_sec: 180", "min_duration_sec: 300").replace("max_age_days: 10", "max_age_days: 14"));
  });
});

describe("setFilters", () => {
  it("writes the data store, seeding it from the root file, and leaves the root file untouched", async () => {
    expect(await setFilters(deps(), { minDurationSec: 240, maxAgeDays: 21 })).toEqual({ status: "ok" });
    expect(readFileSync(join(root, "sources.yaml"), "utf8")).toBe(SOURCES);
    const store = join(root, "data", "sources.yaml");
    const parsed = loadSources(store);
    expect(parsed.filters).toEqual({ min_duration_sec: 240, max_age_days: 21 });
    expect(parsed.youtube).toEqual([{ handle: "@t3dotgg" }]);
    expect(readFileSync(store, "utf8")).toContain("# keep me");
  });

  it.each([
    [0, 10],
    [3601, 10],
    [180, 0],
    [180, 61],
  ])("refuses %s / %s as out_of_range with no file written", async (min, age) => {
    expect(await setFilters(deps(), { minDurationSec: min, maxAgeDays: age })).toEqual({ status: "refused", reason: "out_of_range" });
    expect(existsSync(join(root, "data", "sources.yaml"))).toBe(false);
  });

  it("accepts the bounds themselves", async () => {
    expect(await setFilters(deps(), { minDurationSec: 1, maxAgeDays: 1 })).toEqual({ status: "ok" });
    expect(await setFilters(deps(), { minDurationSec: 3600, maxAgeDays: 60 })).toEqual({ status: "ok" });
  });

  it.each([[1.5, 10], [180, Number.NaN], ["180" as unknown as number, 10]])("refuses a non-integer (%s / %s) as invalid_input, file byte-identical", async (min, age) => {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, "data", "sources.yaml"), SOURCES);
    expect(await setFilters(deps(), { minDurationSec: min, maxAgeDays: age })).toEqual({ status: "refused", reason: "invalid_input" });
    expect(readFileSync(join(root, "data", "sources.yaml"), "utf8")).toBe(SOURCES);
  });

  it("an existing data store is edited in place", async () => {
    mkdirSync(join(root, "data"));
    writeFileSync(join(root, "data", "sources.yaml"), SOURCES.replace("@t3dotgg", "@data"));
    expect(await setFilters(deps(), { minDurationSec: 200, maxAgeDays: 5 })).toEqual({ status: "ok" });
    expect(loadSources(join(root, "data", "sources.yaml"))).toMatchObject({ youtube: [{ handle: "@data" }], filters: { min_duration_sec: 200, max_age_days: 5 } });
  });

  it("a broken sources file is failed, never a fallback", async () => {
    writeFileSync(join(root, "sources.yaml"), "youtube: [");
    expect(await setFilters(deps(), { minDurationSec: 200, maxAgeDays: 5 })).toMatchObject({ status: "failed" });
  });
});
