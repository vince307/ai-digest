// OB-218: every font the stylesheet asks for is listed in the manifest and shipped in public/fonts.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve("src/app/fonts.css"), "utf8");
const manifest = JSON.parse(readFileSync(resolve("public/fonts/manifest.json"), "utf8")) as { file: string }[];

const urls = [...css.matchAll(/url\(\s*["']?\/fonts\/([^"')]+)["']?\s*\)/g)].map((m) => m[1]);

describe("fonts.css", () => {
  it("names at least one font file", () => {
    expect(urls.length).toBeGreaterThan(0);
  });

  it.each(urls)("%s is in the manifest and on disk", (file) => {
    expect(
      manifest.map((m) => m.file),
      `${file} missing from public/fonts/manifest.json`,
    ).toContain(file);
    expect(existsSync(resolve("public/fonts", file)), `${file} missing from public/fonts`).toBe(true);
  });
});
