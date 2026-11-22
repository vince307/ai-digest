// Views use theme roles from src/app/globals.css, never literal colours or bracketed arbitrary values.
// Scans src/app/**/*.tsx and src/components/reading-desk/*.tsx; a hit fails with file:line.
// Also scans src/app/**/*.css (the landing stylesheet) for hex and colour functions; globals.css and fonts.css are the
// token and font sources and are exempt.
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(".");

const PATTERNS: RegExp[] = [
  // Hex colours (#fff, #ffff, #ffffff, #ffffffff); not HTML entities like &#8212;.
  /(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g,
  // Colour functions.
  /\b(?:rgba?|hsla?|hwb|lab|lch|oklch|oklab|color|color-mix)\(/g,
  // Tailwind palette colour classes (bg-blue-500, text-zinc-400/50, bg-white).
  /\b(?:bg|text|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|decoration|divide|placeholder|caret|accent|shadow)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|mauve|mist|olive|taupe)-\d{2,3}|black|white)\b/g,
  // Bracketed arbitrary values (w-[76px], p-[1.5rem], bg-[#fff]); variants like data-[state=open]: are not values.
  /[\w-]+-\[[^\]\s]+\](?!:)/g,
  // Bare arbitrary properties ([overflow-wrap:anywhere]); a variant like [&>svg]: is not one.
  /(?<=^|[\s"'`:])\[[a-z-]+:[^\]\s]+\](?!:)/g,
];

// Known literals, each with its reason. A stale entry fails the test too.
const EXCEPTIONS: { file: string; match: string; reason: string }[] = [
  ...["min-h-[76px]", "grid-cols-[80px_minmax(0,1fr)]", "grid-cols-[80px_minmax(0,1fr)_180px]", "h-[45px]"].map(
    (match) => ({
      file: "src/components/reading-desk/item-row.tsx",
      match,
      reason: "item row grid and thumbnail box; redrawn by the Materiały change",
    }),
  ),
  {
    file: "src/components/reading-desk/app-shell.tsx",
    match: "grid-cols-[minmax(0,1fr)_auto]",
    reason: "mobile top bar grid template; no length or colour, no utility equivalent",
  },
  ...["src/app/items/[id]/item-detail.tsx", "src/components/reading-desk/primitives.tsx"].map((file) => ({
    file,
    match: "max-w-[68ch]",
    reason: "reading measure for prose; follow-up: publish it as a container token",
  })),
];

/** Colour patterns only: the Tailwind-class and bracket patterns are TSX-specific. */
const CSS_PATTERNS: RegExp[] = PATTERNS.slice(0, 2);

/** Every hit of `patterns` in `text` as `file:line: match`. Pure, so the rule itself has rows. */
export function scanText(file: string, text: string, patterns: RegExp[]): string[] {
  const hits: string[] = [];
  text.split("\n").forEach((line, i) => {
    for (const re of patterns) for (const m of line.matchAll(re)) hits.push(`${file}:${i + 1}: ${m[0]}`);
  });
  return hits;
}

const CSS_EXEMPT = new Set(["src/app/globals.css", "src/app/fonts.css"]);

function cssFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return cssFiles(path);
    return e.name.endsWith(".css") && !CSS_EXEMPT.has(path) ? [path] : [];
  });
}

function tsxFiles(dir: string, recursive: boolean): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return recursive ? tsxFiles(path, true) : [];
    return e.name.endsWith(".tsx") ? [path] : [];
  });
}

function scan(): { hits: string[]; used: Set<string> } {
  const files = [...tsxFiles("src/app", true), ...tsxFiles("src/components/reading-desk", false)];
  const hits: string[] = [];
  const used = new Set<string>();
  for (const file of files) {
    readFileSync(join(ROOT, file), "utf8")
      .split("\n")
      .forEach((line, i) => {
        for (const re of PATTERNS) {
          for (const m of line.matchAll(re)) {
            const ex = EXCEPTIONS.find((e) => e.file === file && e.match === m[0]);
            if (ex) used.add(`${ex.file} ${ex.match}`);
            else hits.push(`${file}:${i + 1}: ${m[0]}`);
          }
        }
      });
  }
  for (const file of cssFiles("src/app")) {
    hits.push(...scanText(file, readFileSync(join(ROOT, file), "utf8"), CSS_PATTERNS));
  }
  return { hits, used };
}

describe("UI literals in views", () => {
  const { hits, used } = scan();

  it("has no literal colours or bracketed arbitrary values", () => {
    expect(hits, `use theme roles or tokens from src/app/globals.css:\n${hits.join("\n")}`).toEqual([]);
  });

  it("has no stale exceptions", () => {
    const stale = EXCEPTIONS.filter((e) => !used.has(`${e.file} ${e.match}`)).map((e) => `${e.file}: ${e.match}`);
    expect(stale, `remove these exceptions:\n${stale.join("\n")}`).toEqual([]);
  });
});

describe("scanText over CSS", () => {
  it("flags a hex colour and a colour function", () => {
    expect(scanText("x.css", ".a { color: #12345a; }", CSS_PATTERNS)).toHaveLength(1);
    expect(scanText("x.css", ".a { background: color-mix(in oklab, var(--a), var(--b)); }", CSS_PATTERNS)).toHaveLength(
      1,
    );
  });

  it("passes tokens and gradients made of tokens", () => {
    expect(scanText("x.css", ".a { color: var(--accent); }", CSS_PATTERNS)).toEqual([]);
    expect(scanText("x.css", ".a { background: linear-gradient(105deg, var(--a), var(--b)); }", CSS_PATTERNS)).toEqual(
      [],
    );
  });
});
