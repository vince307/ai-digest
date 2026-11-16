import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runRemoveSource } from "./run-remove-source";

const SOURCES = `youtube:
  - handle: "@a"
  - handle: "@b"
blogs:
  - url: "https://x.example/feed"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
let dir: string;
let out: string[];
let err: string[];
const run = (input: string | undefined) => runRemoveSource({ root: dir, out: (l) => out.push(l), err: (l) => err.push(l) }, input);

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "remove-source-"));
  writeFileSync(join(dir, "sources.yaml"), SOURCES);
  out = [];
  err = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("runRemoveSource", () => {
  it("removes a handle: Removed line, exit 0, data store written, root untouched", async () => {
    expect(await run("@b")).toBe(0);
    expect(out).toEqual(["Removed @b"]);
    expect(readFileSync(join(dir, "data", "sources.yaml"), "utf8")).not.toContain("@b");
    expect(readFileSync(join(dir, "sources.yaml"), "utf8")).toBe(SOURCES);
  });

  it("removes a blog by URL", async () => {
    expect(await run("https://x.example/feed")).toBe(0);
    expect(out).toEqual(["Removed https://x.example/feed"]);
  });

  it("refuses an unlisted source with exit 1 and a Refused line", async () => {
    expect(await run("@zzz")).toBe(1);
    expect(err).toEqual(["Refused @zzz: not_listed"]);
    expect(existsSync(join(dir, "data"))).toBe(false);
  });

  it("refuses the last channel with exit 1", async () => {
    writeFileSync(join(dir, "sources.yaml"), SOURCES.replace('  - handle: "@b"\n', ""));
    expect(await run("@a")).toBe(1);
    expect(err.join("\n")).toContain("last_channel");
  });

  it("exits 2 with the usage when no input is given", async () => {
    expect(await run(undefined)).toBe(2);
    expect(err.join("\n")).toContain("Usage: remove-source <@handle|feed url>");
  });

  it("exits 2 with an Error line (never Refused) on an unreadable store", async () => {
    writeFileSync(join(dir, "sources.yaml"), "youtube: [\n");
    expect(await run("@a")).toBe(2);
    expect(err.join("\n")).toMatch(/^Error: /);
    expect(err.join("\n")).not.toContain("Refused");
  });

  it("exits 2 when the store is busy", async () => {
    const { mkdirSync } = await import("node:fs");
    mkdirSync(join(dir, "data"));
    writeFileSync(join(dir, "data", "sources.yaml.lock"), "other");
    expect(await run("@a")).toBe(2);
    expect(err.join("\n")).toContain("busy");
  }, 10_000);
});
