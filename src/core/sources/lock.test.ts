import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { withSourcesLock } from "./lock";

let root: string;
const lockFile = () => join(root, "data", "sources.yaml.lock");

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "sources-lock-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("withSourcesLock", () => {
  it("holds the lock file while fn runs and removes it afterwards", async () => {
    let during = false;
    const result = await withSourcesLock(root, () => {
      during = existsSync(lockFile());
      return 7;
    });
    expect(result).toBe(7);
    expect(during).toBe(true);
    expect(existsSync(lockFile())).toBe(false);
  });

  it("is exclusive: a second caller gets busy after the wait and its fn never runs", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const first = withSourcesLock(root, () => gate);
    await new Promise((r) => setTimeout(r, 20));
    let ran = false;
    const second = await withSourcesLock(root, () => (ran = true), { waitMs: 80 });
    expect(second).toBe("busy");
    expect(ran).toBe(false);
    expect(existsSync(lockFile())).toBe(true);
    release();
    await first;
    expect(existsSync(lockFile())).toBe(false);
  });

  it("releases the lock when fn throws", async () => {
    await expect(withSourcesLock(root, () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(existsSync(lockFile())).toBe(false);
    expect(await withSourcesLock(root, () => "again")).toBe("again");
  });

  it("removes a stale lock once and runs", async () => {
    mkdirSync(join(root, "data"));
    writeFileSync(lockFile(), "old");
    const old = new Date(Date.now() - 60_000);
    utimesSync(lockFile(), old, old);
    expect(await withSourcesLock(root, () => "ran")).toBe("ran");
    expect(existsSync(lockFile())).toBe(false);
  });

  it("keeps a fresh lock held by someone else and answers busy", async () => {
    mkdirSync(join(root, "data"));
    writeFileSync(lockFile(), "other");
    expect(await withSourcesLock(root, () => "ran", { waitMs: 60 })).toBe("busy");
    expect(existsSync(lockFile())).toBe(true);
  });
});
