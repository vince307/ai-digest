import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

// The role gate (guest-access, FR-029): every entry point of the portal is either owner-guarded, reader-guarded or on
// an explicit open list, and a new one that is none of them fails this suite. The scan is a source scan on purpose: a
// guard that is missing is not observable by any behavioural test of an entry nobody thought to test.

const OPEN_ACTIONS = new Set(["requestLink", "confirmLogin"]); // the login door: there is no session yet
const READER_ACTIONS = new Set(["logout"]);
const OPEN_ROUTES = new Set([
  "api/health/route.ts",
  "api/health/ready/route.ts",
  "api/client-error/route.ts",
  "api/newsletter/subscribe/route.ts",
  "api/newsletter/confirm/route.ts",
  "api/newsletter/unsubscribe/route.ts",
  "api/tester-request/route.ts",
]);
const READER_PAGES = new Set(["items/page.tsx", "items/[id]/page.tsx"]);
const OPEN_PAGES = new Set([
  "login/page.tsx",
  "login/verify/page.tsx",
  "landing/page.tsx",
  "newsletter/confirm/page.tsx",
  "newsletter/unsubscribe/page.tsx",
]);
const SPECIAL_OK = new Set(["layout.tsx"]); // the root layout renders no data; any other layout/metadata file needs a decision
const SPECIAL_FILE =
  /^(layout|template|default|sitemap|robots|manifest|opengraph-image|twitter-image|icon|apple-icon)\.(?:ts|tsx|js|jsx|mdx)$/;
const PAGE_FILE = /^page\.(?:tsx|ts|jsx|js|mdx)$/;
const ROUTE_FILE = /^route\.(?:ts|js)$/;
const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);
const ROUTE_CONFIG =
  /^export const (?:dynamic|revalidate|runtime|maxDuration|preferredRegion|fetchCache|dynamicParams)\b/;
const DIRECTIVE = /["']use server["']/g;
const FILE_DIRECTIVE = /^\s*(?:(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)\s*)*(["'])use server\1/;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return walk(p);
    return /\.(?:ts|tsx|js|jsx|mdx)$/.test(d.name) && !/\.(?:test|spec)\.|\.d\.ts$/.test(d.name) ? [p] : [];
  });
}

/** The text of a function body (after its opening brace), or null when the signature cannot be read. */
function bodyOf(text: string, headerEnd: number): string | null {
  let i = text.indexOf("(", headerEnd);
  if (i < 0) return null;
  let depth = 0;
  for (; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")" && --depth === 0) break;
  }
  let angle = 0;
  for (i++; i < text.length; i++) {
    const c = text[i];
    if (c === "<") angle++;
    else if (c === ">" && text[i - 1] !== "=") angle--;
    else if (c === "{" && angle === 0) return text.slice(i + 1);
  }
  return null;
}

const strip = (body: string): string => body.replace(/^(?:\s|\/\/[^\n]*\n|\/\*[\s\S]*?\*\/)*/, "");

interface Found {
  issues: string[];
  ownerActions: number;
  ownerPages: number;
  ownerRouteMethods: number;
}

/** Scans a `src` tree; every issue is `<path under src>: <symbol or reason>`. */
export function scanRoles(srcRoot: string): Found {
  const appRoot = join(srcRoot, "app");
  const found: Found = { issues: [], ownerActions: 0, ownerPages: 0, ownerRouteMethods: 0 };
  const report = (file: string, what: string) => found.issues.push(`${relative(srcRoot, file)}: ${what}`);

  for (const file of walk(srcRoot)) {
    const text = readFileSync(file, "utf8");
    const rel = relative(appRoot, file);
    const inApp = !rel.startsWith("..");
    const name = file.slice(file.lastIndexOf("/") + 1);

    // (1) a directive that is not the file's first statement is an inline Server Action
    const fileLevel = FILE_DIRECTIVE.exec(text);
    for (const m of text.matchAll(DIRECTIVE)) {
      if (fileLevel === null || m.index !== fileLevel[0].length - m[0].length) report(file, "inline use server");
    }

    // (2) a "use server" file: only async functions, each starting with a guard
    if (fileLevel !== null) {
      for (const m of text.matchAll(/^export\b(?!\s+(?:type|interface)\b)[^\n]*/gm)) {
        const fn = /^export async function (\w+)\s*(?:<[^>]*>)?\(/.exec(m[0]);
        if (fn === null) {
          report(file, `export form not an async function: ${m[0].split(/[=({]/)[0]!.trim()}`);
          continue;
        }
        const symbol = fn[1]!;
        const body = bodyOf(text, m.index!);
        const first = body === null ? "" : strip(body);
        if (OPEN_ACTIONS.has(symbol)) continue;
        if (READER_ACTIONS.has(symbol)) {
          if (!first.startsWith("await requireReader()") && !/^const [\w{}, ]+ = await requireReader\(\)/.test(first))
            report(file, symbol);
          continue;
        }
        if (first.startsWith("await requireOwner()") || /^const [\w{}, ]+ = await requireOwner\(\)/.test(first))
          found.ownerActions++;
        else report(file, symbol);
      }
    }

    if (!inApp) continue;

    // (3) pages
    if (PAGE_FILE.test(name)) {
      if (OPEN_PAGES.has(rel)) continue;
      const reader = READER_PAGES.has(rel);
      const guard = reader ? "requireReader" : "requireOwner";
      if (
        new RegExp(`\\{\\s*(?:await connection\\(\\);\\s*)?(?:const [\\w{}, ]+ = )?await ${guard}\\(\\)`).test(text)
      ) {
        if (!reader) found.ownerPages++;
      } else report(file, reader ? "reader page without requireReader()" : "page without requireOwner()");
      continue;
    }

    // (4) routes
    if (ROUTE_FILE.test(name)) {
      if (OPEN_ROUTES.has(rel)) continue;
      for (const m of text.matchAll(/^export\b[^\n]*/gm)) {
        if (/^export (?:type|interface)\b/.test(m[0]) || ROUTE_CONFIG.test(m[0])) continue;
        const fn = /^export (?:async )?function (\w+)\s*\(/.exec(m[0]);
        if (fn === null || !METHODS.has(fn[1]!)) {
          report(file, `export form not an HTTP method: ${m[0].split(/[=({]/)[0]!.trim()}`);
          continue;
        }
        const body = bodyOf(text, m.index!);
        const first = body === null ? "" : strip(body).replace(/^await connection\(\);\s*/, "");
        if (/^const \w+ = await routeSession\("owner"\);/.test(first)) found.ownerRouteMethods++;
        else report(file, fn[1]!);
      }
      continue;
    }

    // (5) any other file that can answer a request
    if (SPECIAL_FILE.test(name) && !SPECIAL_OK.has(rel)) report(file, "unreviewed layout or metadata route");
  }

  // no leftover of the removed guard anywhere in the tree, tests included (a mock of it would hide a missing guard)
  return found;
}

function leftovers(srcRoot: string): string[] {
  const all = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
      const p = join(dir, d.name);
      return d.isDirectory() ? all(p) : /\.(?:ts|tsx|js|jsx)$/.test(d.name) ? [p] : [];
    });
  return all(srcRoot)
    .filter((f) => !f.endsWith("role-guard-scan.test.ts"))
    .filter((f) => /\brequireSession\b/.test(readFileSync(f, "utf8")))
    .map((f) => `${relative(srcRoot, f)}: requireSession`);
}

describe("every owner entry point of src/ is role-guarded", () => {
  const real = scanRoles("src");

  it("reports no unguarded page, route method, Server Action or unreviewed layout", () => {
    expect(real.issues).toEqual([]);
  });

  it("finds the known entry points", () => {
    expect(real.ownerActions).toBeGreaterThanOrEqual(24);
    expect(real.ownerPages).toBeGreaterThanOrEqual(5);
    expect(real.ownerRouteMethods).toBeGreaterThanOrEqual(4);
  });

  it("leaves no requireSession in src/", () => {
    expect(leftovers("src")).toEqual([]);
  });
});

describe("the scan reports every shape of a missed entry point", () => {
  const root = mkdtempSync(join(tmpdir(), "role-scan-"));
  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  put(
    "app/a/actions.ts",
    `"use server";\nexport async function guarded(x: string): Promise<void> {\n  await requireOwner();\n}\n` +
      `export async function bare(x: string): Promise<{ ok: boolean }> {\n  await other();\n  await requireOwner();\n  return { ok: true };\n}\n` +
      `export const arrow = async () => { await requireOwner(); };\n` +
      `export async function logout() {\n  await requireReader();\n}\n` +
      `export async function requestLink() {\n  return 1;\n}\n`,
  );
  put(
    "app/b/inline.tsx",
    `export function C() {\n  async function go() {\n    "use server";\n    await requireOwner();\n  }\n  return go;\n}\n`,
  );
  put("app/c/page.tsx", `export default function P() {\n  return null;\n}\n`);
  put(
    "app/d/page.tsx",
    `async function V() {\n  await connection();\n  await requireOwner();\n}\nexport default function P() {\n  return V;\n}\n`,
  );
  put(
    "app/items/page.tsx",
    `async function V() {\n  await connection();\n}\nexport default function P() {\n  return V;\n}\n`,
  );
  put(
    "app/api/x/route.ts",
    `export async function GET(): Promise<Response> {\n  const s = await routeSession("owner");\n  if (s instanceof Response) return s;\n  return Response.json({});\n}\n` +
      `export async function POST(): Promise<Response> {\n  return Response.json({});\n}\n` +
      `export const DELETE = async () => Response.json({});\n`,
  );
  put("app/api/health/route.ts", `export function GET() {\n  return new Response("ok");\n}\n`);
  put("app/e/layout.tsx", `export default function L({ children }: { children: unknown }) {\n  return children;\n}\n`);
  put("app/layout.tsx", `export default function L({ children }: { children: unknown }) {\n  return children;\n}\n`);
  put("app/f/not-found.tsx", `export default function N() {\n  return null;\n}\n`);
  put("lib/inline.ts", `export function z() {\n  return async () => {\n    'use server';\n  };\n}\n`);

  const issues = scanRoles(root).issues;

  it.each([
    ["an unguarded Server Action", "app/a/actions.ts: bare"],
    ["an export const action", "app/a/actions.ts: export form not an async function: export const arrow"],
    ["an inline use server in app", "app/b/inline.tsx: inline use server"],
    ["an inline use server outside app", "lib/inline.ts: inline use server"],
    ["an unguarded page", "app/c/page.tsx: page without requireOwner()"],
    ["a reader page without requireReader", "app/items/page.tsx: reader page without requireReader()"],
    ["an unguarded route method", "app/api/x/route.ts: POST"],
    [
      "a route that is not a method function",
      "app/api/x/route.ts: export form not an HTTP method: export const DELETE",
    ],
    ["a new layout", "app/e/layout.tsx: unreviewed layout or metadata route"],
  ])("%s", (_what, line) => {
    expect(issues).toContain(line);
  });

  it("passes what is guarded or on an open list, and nothing else", () => {
    expect(issues.sort()).toEqual(
      [
        "app/a/actions.ts: bare",
        "app/a/actions.ts: export form not an async function: export const arrow",
        "app/b/inline.tsx: inline use server",
        "app/c/page.tsx: page without requireOwner()",
        "app/items/page.tsx: reader page without requireReader()",
        "app/api/x/route.ts: POST",
        "app/api/x/route.ts: export form not an HTTP method: export const DELETE",
        "app/e/layout.tsx: unreviewed layout or metadata route",
        "lib/inline.ts: inline use server",
      ].sort(),
    );
  });
});
