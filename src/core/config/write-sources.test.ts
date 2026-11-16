import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeFileAtomic } from "../fs-atomic";
import { parseSources } from "./sources";
import { addSourceEntry, removeSourceEntry, SourceEditError } from "./write-sources";

const base = `youtube:
  - handle: "@a"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;

describe("addSourceEntry", () => {
  it("appends a YouTube handle", () => {
    const out = addSourceEntry(base, { kind: "youtube", handle: "@b" }, "t");
    expect(parseSources(out, "t").youtube.map((y) => y.handle)).toEqual(["@a", "@b"]);
  });

  it("appends a blog to an existing sequence", () => {
    const text = `${base}blogs:\n  - url: "https://a.example/feed"\n`;
    const out = addSourceEntry(text, { kind: "blog", url: "https://b.example/feed" }, "t");
    expect(parseSources(out, "t").blogs.map((b) => b.url)).toEqual([
      "https://a.example/feed",
      "https://b.example/feed",
    ]);
  });

  it("creates blogs as a one-item sequence when the key is missing", () => {
    const out = addSourceEntry(base, { kind: "blog", url: "https://b.example/feed" }, "t");
    expect(parseSources(out, "t").blogs).toEqual([{ url: "https://b.example/feed" }]);
    expect(out).toMatch(/blogs:\n\s+- url:/);
  });

  it("writes new values double-quoted, like the rest of the file", () => {
    const text = `${base}blogs:\n  - url: "https://a.example/feed"\n`;
    expect(addSourceEntry(text, { kind: "blog", url: "https://b.example/feed" }, "t")).toContain(
      '  - url: "https://b.example/feed"',
    );
    expect(addSourceEntry(base, { kind: "blog", url: "https://b.example/feed" }, "t")).toContain(
      'url: "https://b.example/feed"',
    );
    expect(addSourceEntry(base, { kind: "youtube", handle: "@b" }, "t")).toContain('  - handle: "@b"');
  });

  it("handles `blogs: []`", () => {
    const out = addSourceEntry(`${base}blogs: []\n`, { kind: "blog", url: "https://b.example/f" }, "t");
    expect(parseSources(out, "t").blogs).toEqual([{ url: "https://b.example/f" }]);
  });

  it("throws the schema message for a duplicate or a bad handle", () => {
    expect(() => addSourceEntry(base, { kind: "youtube", handle: "@A" }, "t")).toThrow(/duplicate handle/);
    expect(() => addSourceEntry(base, { kind: "youtube", handle: "@żółw" }, "t")).toThrow(/handle/);
  });

  it("keeps comments and key order on the tracked sources.yaml", () => {
    const original = readFileSync(resolve(__dirname, "../../../sources.yaml"), "utf8");
    const out = addSourceEntry(original, { kind: "youtube", handle: "@NewOne" }, "t");
    for (const c of ["# Sources for the weekly AI digest. Edit freely.", "# Polish, keep for reference", "# Blogs (feed URLs) are collected by `fetch` and summarised like videos.", "# minimum length in seconds", "# safety net if a run is missed"]) {
      expect(out).toContain(c);
    }
    const keys = ["\nyoutube:", "# Blogs (feed URLs)", "\nblogs:", "\nfilters:"].map((k) => out.indexOf(k));
    expect(keys).toEqual([...keys].sort((x, y) => x - y));
    expect(keys.every((k) => k >= 0)).toBe(true);
    const before = parseSources(original, "t");
    expect(parseSources(out, "t")).toEqual({
      ...before,
      youtube: [...before.youtube, { handle: "@NewOne" }],
    });
  });
});

const full = `# top comment
youtube:
  - handle: "@a"   # keep a
  - handle: "@B"
blogs:
  - url: "https://www.x.example/feed/"   # keep blog
  - url: "https://y.example/feed"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
const codeOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof SourceEditError ? e.code : `other:${String(e)}`;
  }
  return "none";
};

describe("removeSourceEntry", () => {
  it("removes a handle case-insensitively and keeps comments and order", () => {
    const out = removeSourceEntry(full, { kind: "youtube", handle: "@b" }, "t");
    expect(parseSources(out, "t").youtube).toEqual([{ handle: "@a" }]);
    expect(out).toContain("# top comment");
    expect(out).toContain("# keep a");
    expect(out).toContain("# keep blog");
  });

  it("removes a blog matched by its normalised URL", () => {
    const out = removeSourceEntry(full, { kind: "blog", url: "http://x.example/feed" }, "t");
    expect(parseSources(out, "t").blogs).toEqual([{ url: "https://y.example/feed" }]);
    expect(out).not.toContain("x.example");
  });

  it("removing the last blog leaves a valid file", () => {
    const text = `${full.replace('  - url: "https://y.example/feed"\n', "")}`;
    const out = removeSourceEntry(text, { kind: "blog", url: "https://www.x.example/feed/" }, "t");
    expect(parseSources(out, "t").blogs).toEqual([]);
  });

  it("refuses an entry that is not listed", () => {
    expect(codeOf(() => removeSourceEntry(full, { kind: "youtube", handle: "@zzz" }, "t"))).toBe("not_listed");
    expect(codeOf(() => removeSourceEntry(full, { kind: "blog", url: "https://nope.example/feed" }, "t"))).toBe("not_listed");
  });

  it("refuses to remove the last channel", () => {
    expect(codeOf(() => removeSourceEntry(base, { kind: "youtube", handle: "@a" }, "t"))).toBe("last_channel");
  });

  it("reports a file that does not parse as invalid", () => {
    expect(codeOf(() => removeSourceEntry("youtube: [\n", { kind: "youtube", handle: "@a" }, "t"))).toBe("invalid");
  });
});

describe("blog and handle duplicates", () => {
  const withBlog = (url: string) => `${base}blogs:\n  - url: "${url}"\n`;
  it("carries the label in the error", () => {
    expect(() => parseSources("youtube: []\n", "my-label")).toThrow(/^Invalid my-label:/);
  });
  it("rejects case-only handle duplicates", () => {
    expect(() => parseSources(base.replace("@a", "@Ab") + "", "t")).not.toThrow();
    expect(() => parseSources(base.replace('  - handle: "@a"', '  - handle: "@a"\n  - handle: "@A"'), "t")).toThrow(/duplicate handle/);
  });
  it.each([
    ["https://x.example/feed/", "trailing slash"],
    ["https://X.Example/feed", "host case"],
    ["https://www.x.example/feed", "www"],
    ["http://x.example/feed", "scheme"],
  ])("rejects blog duplicate by %s (%s)", (dup) => {
    const text = `${base}blogs:\n  - url: "https://x.example/feed"\n  - url: "${dup}"\n`;
    expect(() => parseSources(text, "t")).toThrow(/duplicate blog/);
    expect(() => parseSources(withBlog("https://x.example/feed"), "t")).not.toThrow();
  });
});

describe("writeFileAtomic", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "aidigest-atomic-"));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("replaces the file and leaves no temp file", () => {
    const p = join(dir, "sub", "f.txt");
    writeFileAtomic(p, "one");
    writeFileAtomic(p, "two");
    expect(readFileSync(p, "utf8")).toBe("two");
    expect(readdirSync(join(dir, "sub"))).toEqual(["f.txt"]);
  });

  it("cleans the temp file and keeps the old content when the rename fails", () => {
    const p = join(dir, "target");
    // a directory as target makes renameSync fail
    writeFileSync(join(dir, "other"), "x");
    mkdirSync(p);
    expect(() => writeFileAtomic(p, "new")).toThrow();
    expect(readdirSync(dir).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });
});
