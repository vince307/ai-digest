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
  "api/demo/request/route.ts",
]);
const READER_PAGES = new Set(["items/page.tsx", "items/[id]/page.tsx"]);
// The demo role (demo-account): pages open to the owner and a demo visitor (`requireViewer()`, phase 4), and
// the one Server Action only a demo session may call (`await requireDemo()` first), filled by phase 5.
const VIEWER_PAGES = new Set<string>(["page.tsx", "sources/page.tsx", "settings/page.tsx", "guests/page.tsx"]);
const DEMO_ACTIONS = new Set<string>(["sendDemoSampleAction"]);
// An async component of a page file that reads `src/core` yet needs no guard: `<path under app>:<name>`, with the reason.
const PURE_COMPONENTS = new Map<string, string>([
  ["page.tsx:WeekLabel", "clock only, no store: the ISO week label of the dashboard eyebrow"],
]);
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
  viewerPages: number;
  ownerRouteMethods: number;
}

interface ScanLists {
  viewerPages: ReadonlySet<string>;
  demoActions: ReadonlySet<string>;
  pureComponents: ReadonlyMap<string, string>;
}
const REAL_LISTS: ScanLists = { viewerPages: VIEWER_PAGES, demoActions: DEMO_ACTIONS, pureComponents: PURE_COMPONENTS };

/** The text of a function body from its opening brace to the matching closing one, or null. */
function wholeBody(text: string, headerEnd: number): string | null {
  const rest = bodyOf(text, headerEnd);
  if (rest === null) return null;
  let depth = 1;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "{") depth++;
    else if (rest[i] === "}" && --depth === 0) return rest.slice(0, i);
  }
  return rest;
}

/** Names a page file imports from `src/core` or from a props builder module. */
function dataImports(text: string): string[] {
  const names: string[] = [];
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    if (!/(?:\/core\/|props$)/.test(m[2]!)) continue;
    for (const part of m[1]!.split(",")) {
      const n = part
        .trim()
        .split(/\s+as\s+/)
        .pop()
        ?.trim();
      if (n && !n.startsWith("type ")) names.push(n);
    }
  }
  return names;
}

const GUARD_CALL = /\bawait (?:requireOwner|requireReader|requireViewer|requireDemo)\(\)/;
const NON_DATA_AWAIT =
  /^await (?:connection|requireOwner|requireReader|requireViewer|requireDemo)\(\)|^await (?:params|searchParams)\b/;

/** Scans a `src` tree; every issue is `<path under src>: <symbol or reason>`. */
export function scanRoles(srcRoot: string, lists: ScanLists = REAL_LISTS): Found {
  const appRoot = join(srcRoot, "app");
  const found: Found = { issues: [], ownerActions: 0, ownerPages: 0, viewerPages: 0, ownerRouteMethods: 0 };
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
        if (lists.demoActions.has(symbol)) {
          if (!first.startsWith("await requireDemo()") && !/^const [\w{}, ]+ = await requireDemo\(\)/.test(first))
            report(file, symbol);
          continue;
        }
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
      const viewer = lists.viewerPages.has(rel);
      const guardName = viewer ? "requireViewer" : reader ? "requireReader" : "requireOwner";
      if (
        new RegExp(`\\{\\s*(?:await connection\\(\\);\\s*)?(?:const [\\w{}, ]+ = )?await ${guardName}\\(\\)`).test(text)
      ) {
        if (viewer) found.viewerPages++;
        else if (!reader) found.ownerPages++;
      } else
        report(
          file,
          viewer
            ? "viewer page without requireViewer()"
            : reader
              ? "reader page without requireReader()"
              : "page without requireOwner()",
        );

      // every async component that reads core data calls the page's guard before its first await of data
      const imported = dataImports(text);
      for (const m of text.matchAll(/^(?:export default )?async function (\w+)\s*(?:<[^>]*>)?\(/gm)) {
        const comp = m[1]!;
        const body = wholeBody(text, m.index!) ?? "";
        if (!imported.some((n) => new RegExp(`\\b${n}\\b`).test(body))) continue;
        if (lists.pureComponents.has(`${rel}:${comp}`)) continue;
        const guard = GUARD_CALL.exec(body);
        if (guard === null) {
          report(file, `data component without guard: ${comp}`);
          continue;
        }
        for (const a of body.matchAll(/\bawait [^;]*/g)) {
          if (a.index! >= guard.index) break;
          if (!NON_DATA_AWAIT.test(a[0])) {
            report(file, `data read before guard: ${comp}`);
            break;
          }
        }
      }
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
    expect(real.ownerActions).toBeGreaterThanOrEqual(25);
    expect(real.ownerPages + real.viewerPages).toBeGreaterThanOrEqual(5);
    // The four read-only views are open to a demo visitor (demo-account phase 4), the dashboard, sources, settings and guests.
    expect(real.viewerPages).toBe(4);
    expect(real.ownerRouteMethods).toBeGreaterThanOrEqual(4);
  });

  it("lists the one demo action and counts the contacts removal as an owner action (demo-account phase 5)", () => {
    expect([...DEMO_ACTIONS]).toEqual(["sendDemoSampleAction"]);
    const demo = readFileSync("src/app/demo-actions.ts", "utf8");
    expect(demo).toMatch(
      /export async function sendDemoSampleAction\(_prev: DemoSampleState\)[^{]*\{\s*const session = await requireDemo\(\);/,
    );
    // takes no address from the request: its only input is the previous state
    expect(demo).not.toMatch(/FormData|\.get\(/);
    const guests = readFileSync("src/app/guests/actions.ts", "utf8");
    expect(guests).toMatch(/export async function removeDemoContactAction\([^)]*\)[^{]*\{\s*await requireOwner\(\);/);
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
  put(
    "app/v/page.tsx",
    `async function V() {\n  await connection();\n  await requireOwner();\n}\nexport default function P() {\n  return V;\n}\n`,
  );
  put(
    "app/g/page.tsx",
    `import { readThing } from "../../core/x";\nasync function V() {\n  await connection();\n  await requireOwner();\n}\nasync function Data() {\n  return await readThing();\n}\nexport default function P() {\n  return [V, Data];\n}\n`,
  );
  put(
    "app/h/page.tsx",
    `import { readThing } from "../../core/x";\nasync function V() {\n  await connection();\n  const x = await readThing();\n  await requireOwner();\n  return x;\n}\nexport default function P() {\n  return V;\n}\n`,
  );
  put(
    "app/k/page.tsx",
    `import { readThing } from "../../core/x";\nasync function V() {\n  await connection();\n  await requireViewer();\n  return await readThing();\n}\nasync function Pure() {\n  return readThing();\n}\nexport default function P() {\n  return [V, Pure];\n}\n`,
  );
  put(
    "app/m/actions.ts",
    `"use server";\nexport async function demoOk() {\n  await requireDemo();\n}\nexport async function demoBad() {\n  await requireOwner();\n}\nexport async function ownerViaViewer() {\n  await requireViewer();\n}\n`,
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

  const lists: ScanLists = {
    viewerPages: new Set(["v/page.tsx", "k/page.tsx"]),
    demoActions: new Set(["demoOk", "demoBad"]),
    pureComponents: new Map([["k/page.tsx:Pure", "a fixture exemption"]]),
  };
  const found = scanRoles(root, lists);
  const issues = found.issues;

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
    ["a viewer page guarded by requireOwner", "app/v/page.tsx: viewer page without requireViewer()"],
    ["a demo action without requireDemo", "app/m/actions.ts: demoBad"],
    ["an owner action that calls requireViewer", "app/m/actions.ts: ownerViaViewer"],
    [
      "an async data component after the guard in another function",
      "app/g/page.tsx: data component without guard: Data",
    ],
    ["a data read before the guard", "app/h/page.tsx: data read before guard: V"],
  ])("%s", (_what, line) => {
    expect(issues).toContain(line);
  });

  it("counts a guarded viewer page and passes a listed pure component", () => {
    expect(found.viewerPages).toBe(1);
    expect(issues.filter((i) => i.startsWith("app/k/"))).toEqual([]);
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
        "app/v/page.tsx: viewer page without requireViewer()",
        "app/m/actions.ts: demoBad",
        "app/m/actions.ts: ownerViaViewer",
        "app/g/page.tsx: data component without guard: Data",
        "app/h/page.tsx: data read before guard: V",
        "app/h/page.tsx: page without requireOwner()",
        "lib/inline.ts: inline use server",
      ].sort(),
    );
  });
});
