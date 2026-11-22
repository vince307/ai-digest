import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

/** The body of the block that starts at `header` (a regexp anchored on the whole selector line). */
function block(header: RegExp): string {
  const m = header.exec(css);
  if (!m) throw new Error(`block not found: ${header}`);
  const start = m.index + m[0].length;
  const end = css.indexOf("\n}", start);
  return css.slice(start, end);
}

const names = (body: string) => new Set([...body.matchAll(/^\s+(--[\w-]+):/gm)].map((m) => m[1]));

const light = names(block(/^:root,\n\.light \{/m));
const dark = names(block(/^\.dark \{/m));

describe("globals.css theme tokens", () => {
  it("declares the same custom properties in the light and the dark block", () => {
    expect(light.size).toBeGreaterThan(20);
    expect([...light].filter((n) => !dark.has(n))).toEqual([]);
    expect([...dark].filter((n) => !light.has(n))).toEqual([]);
  });

  it("carries the Signal gradient, feature and highlight names in both themes", () => {
    for (const n of [
      "--gradient-start",
      "--gradient-end",
      "--gradient-foreground",
      "--feature-start",
      "--feature-end",
      "--highlight-start",
      "--highlight-end",
    ]) {
      expect(light.has(n), `light ${n}`).toBe(true);
      expect(dark.has(n), `dark ${n}`).toBe(true);
    }
  });

  it("carries the dialog shadow in both themes", () => {
    expect(light.has("--shadow-dialog"), "light --shadow-dialog").toBe(true);
    expect(dark.has("--shadow-dialog"), "dark --shadow-dialog").toBe(true);
  });

  it("declares the motion tokens once, on :root, and uses them in .panel-reveal", () => {
    const root = names(block(/^:root \{/m));
    expect(root.has("--motion-fast")).toBe(true);
    expect(root.has("--motion-ease")).toBe(true);
    expect(css.match(/--motion-fast:/g)).toHaveLength(1);
    expect(css.match(/--motion-ease:/g)).toHaveLength(1);
    expect(block(/^ {2}\.panel-reveal \{/m)).toContain("var(--motion-fast)");
  });

  it("declares the Signal layout tokens of /sources and /settings in @theme with their values", () => {
    const theme = block(/^@theme \{/m);
    for (const [name, value] of [
      ["--grid-template-columns-sources", "minmax(0, 1.7fr) minmax(16.25rem, 1fr)"],
      ["--container-dialog", "27.5rem"],
      ["--spacing-section-index", "10rem"],
      ["--spacing-section-index-narrow", "8.125rem"],
      ["--spacing-editor", "18.75rem"],
      ["--leading-editor", "1.9"],
    ] as const) {
      expect(theme, name).toContain(`${name}: ${value};`);
    }
  });
});
