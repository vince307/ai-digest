import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { cn, THEME_FONT_SIZES } from "./utils";

describe("cn", () => {
  it("keeps a theme font size beside a text colour", () => {
    expect(cn("text-small font-medium", "text-foreground")).toBe("text-small font-medium text-foreground");
    expect(cn("text-small", "text-text-muted")).toBe("text-small text-text-muted");
    expect(cn("text-body text-watch-foreground")).toBe("text-body text-watch-foreground");
  });

  it("still lets a later font size or colour win over an earlier one", () => {
    expect(cn("text-body", "text-small")).toBe("text-small");
    expect(cn("text-small text-foreground", "text-destructive")).toBe("text-small text-destructive");
  });

  it("names exactly the font sizes of the stylesheet's @theme", () => {
    const css = readFileSync(resolve(process.cwd(), "src/app/globals.css"), "utf8");
    const names = [...css.matchAll(/^\s*--text-([a-z0-9]+)--line-height:/gm)].map((m) => m[1]);
    expect([...names].sort()).toEqual([...THEME_FONT_SIZES].sort());
  });
});
