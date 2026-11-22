// Global CSS stays loaded after client navigation, so an unscoped landing rule would restyle the portal.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const LANDING = resolve("src/app/landing");

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return cssFiles(p);
    return name.endsWith(".css") ? [p] : [];
  });
}

const SCOPES = [".signal-landing", "html:has(.signal-landing)"];

/** Selectors (and refused at-rules) of `css` that are not under the landing scope. Comments are ignored. */
export function unscopedSelectors(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const hits: string[] = [];
  let prelude = "";
  const stack: ("rules" | "block")[] = ["rules"];
  for (const ch of text) {
    if (ch === "{") {
      const head = prelude.trim();
      prelude = "";
      if (head.startsWith("@keyframes") || head.startsWith("@-webkit-keyframes")) {
        hits.push(head);
        stack.push("block");
      } else if (head.startsWith("@")) {
        stack.push("rules");
      } else if (stack[stack.length - 1] === "rules") {
        for (const sel of head.split(",").map((x) => x.trim())) {
          if (
            sel &&
            !SCOPES.some(
              (sc) =>
                sel === sc ||
                sel.startsWith(`${sc} `) ||
                sel.startsWith(`${sc}.`) ||
                sel.startsWith(`${sc}:`) ||
                sel.startsWith(`${sc}>`) ||
                sel.startsWith(`${sc}[`),
            )
          )
            hits.push(sel);
        }
        stack.push("block");
      } else {
        stack.push("block");
      }
    } else if (ch === "}") {
      stack.pop();
      prelude = "";
    } else if (ch === ";" && stack[stack.length - 1] === "block") {
      prelude = "";
    } else if (stack[stack.length - 1] === "rules") {
      prelude += ch;
    }
  }
  return hits;
}

describe("unscopedSelectors", () => {
  it("flags a bare element rule", () => {
    expect(unscopedSelectors("body { margin: 0; }")).toEqual(["body"]);
  });

  it("flags only the unscoped member of a selector list", () => {
    expect(unscopedSelectors(".signal-landing h1, .x { margin: 0; }")).toEqual([".x"]);
  });

  it("accepts scoped rules, also nested in @media, and ignores comments", () => {
    const css =
      "/* body { } */ @media (min-width: 40rem) { .signal-landing a { color: var(--accent); } }\nhtml:has(.signal-landing) { scroll-behavior: smooth; }";
    expect(unscopedSelectors(css)).toEqual([]);
  });

  it("refuses @keyframes", () => {
    expect(unscopedSelectors("@keyframes spin { from { opacity: 0; } to { opacity: 1; } }")).toEqual([
      "@keyframes spin",
    ]);
  });
});

describe("landing stylesheets", () => {
  it("scope every rule under .signal-landing", () => {
    for (const file of cssFiles(LANDING)) {
      expect(unscopedSelectors(readFileSync(file, "utf8")), file).toEqual([]);
    }
  });
});
