// portal-local.sh usage, the standalone .env removal and the stale-reuse refusal: the serving itself is proven by
// `portal-local.sh smoke 3100` in the phase gate.
import { spawn, spawnSync } from "node:child_process";
import { createServer as createNetServer } from "node:net";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/portal-local.sh");
const run = (...args: string[]) => spawnSync("bash", [SCRIPT, ...args], { encoding: "utf8" });

describe("portal-local.sh usage", () => {
  it.each([[[]], [["serve"]], [["bogus", "3100"]], [["serve", "80"]], [["smoke", "abc"]], [["serve", "70000"]]])(
    "exits 2 on bad arguments %j",
    (args) => {
      const r = run(...args);
      expect(r.status).toBe(2);
      expect(r.stderr).toContain("usage:");
    },
  );

  it.each(["3000", "4321"])("refuses protected port %s", (port) => {
    const r = run("smoke", port);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("protected");
  });
});

describe("portal-local.sh serve", () => {
  it("removes the repo .env that next build copies into the standalone tree before starting", () => {
    // The image never carries it (.dockerignore); a local portal must not load engine secrets from it either.
    const root = mkdtempSync(join(tmpdir(), "portal-local-"));
    try {
      mkdirSync(join(root, "scripts"));
      mkdirSync(join(root, ".next", "standalone"), { recursive: true });
      mkdirSync(join(root, ".next", "static"), { recursive: true });
      writeFileSync(join(root, ".next", "standalone", "server.js"), "");
      writeFileSync(join(root, ".next", "standalone", ".env"), "CLAUDE_CODE_OAUTH_TOKEN=not-a-real-value\n");
      copyFileSync(SCRIPT, join(root, "scripts", "portal-local.sh"));
      const r = spawnSync("bash", [join(root, "scripts", "portal-local.sh"), "serve", "3199"], { encoding: "utf8" });
      expect(r.status).toBe(0);
      expect(existsSync(join(root, ".next", "standalone", ".env"))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("portal-local.sh serve environment", () => {
  /** A hermetic copy of the script with a stub `node` that writes the env it was started with. */
  function serveEnv(extra: Record<string, string>): {
    env: Record<string, string>;
    configDirExists: boolean;
    status: number | null;
  } {
    const root = mkdtempSync(join(tmpdir(), "portal-local-"));
    try {
      mkdirSync(join(root, "scripts"));
      mkdirSync(join(root, "bin"));
      mkdirSync(join(root, ".next", "standalone"), { recursive: true });
      mkdirSync(join(root, ".next", "static"), { recursive: true });
      writeFileSync(join(root, ".next", "standalone", "server.js"), "");
      writeFileSync(join(root, "bin", "node"), `#!/bin/bash\nenv > "${join(root, "env.txt")}"\n`, { mode: 0o755 });
      copyFileSync(SCRIPT, join(root, "scripts", "portal-local.sh"));
      const r = spawnSync("bash", [join(root, "scripts", "portal-local.sh"), "serve", "3199"], {
        encoding: "utf8",
        env: { ...process.env, PATH: `${join(root, "bin")}:${process.env.PATH}`, ...extra },
      });
      const lines = readFileSync(join(root, "env.txt"), "utf8").split("\n");
      const env = Object.fromEntries(
        lines.filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
      );
      return {
        env,
        configDirExists: env.CLAUDE_CONFIG_DIR ? existsSync(env.CLAUDE_CONFIG_DIR) : true,
        status: r.status,
      };
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  it("never hands the served portal a subscription token or an API key", () => {
    const r = serveEnv({ CLAUDE_CODE_OAUTH_TOKEN: "tok-not-real", ANTHROPIC_API_KEY: "sk-not-real" });
    expect(r.status).toBe(0);
    expect(r.env.CLAUDE_CODE_OAUTH_TOKEN).toBeUndefined();
    expect(r.env.ANTHROPIC_API_KEY).toBeUndefined();
  });

  it("never hands the served portal the YouTube key, so a local, E2E or visual portal never reaches YouTube", () => {
    const r = serveEnv({ YOUTUBE_API_KEY: "AIzaSyNOT-REAL" });
    expect(r.status).toBe(0);
    expect(r.env.YOUTUBE_API_KEY).toBeUndefined();
  });

  it("points CLAUDE_CONFIG_DIR at a fresh empty directory it removes on exit", () => {
    const own = mkdtempSync(join(tmpdir(), "own-claude-"));
    try {
      const r = serveEnv({ CLAUDE_CONFIG_DIR: own });
      expect(r.env.CLAUDE_CONFIG_DIR).toBeTruthy();
      expect(r.env.CLAUDE_CONFIG_DIR).not.toBe(own);
      expect(r.configDirExists).toBe(false);
      expect(existsSync(own)).toBe(true);
    } finally {
      rmSync(own, { recursive: true, force: true });
    }
  });
});

const NEEDLE = '<a class="login" href="/login"><span>Zaloguj</span>';
const H1 = "<h1>Mniej szumu.<!-- --> <span>Więcej konkretów.</span></h1>";
const PRIVATE = "private, no-store";

interface Fixture {
  landing?: string;
  cacheControl?: string | null;
  headCacheControl?: string | null;
}

/** A fake portal: landing for no or a bogus cookie, a dashboard for any other cookie. */
function fakePortal(f: Fixture = {}): Server {
  const landing = f.landing ?? `${NEEDLE}${H1}`;
  return createServer((req, res) => {
    const cookie = String(req.headers.cookie ?? "");
    if (req.url === "/api/health") return void res.end("ok");
    if (req.url === "/api/health/ready") return void res.writeHead(503).end("ready=no\n");
    if (req.url === "/") {
      const headers: Record<string, string> = {};
      const cc =
        req.method === "HEAD"
          ? f.headCacheControl === undefined
            ? PRIVATE
            : f.headCacheControl
          : f.cacheControl === undefined
            ? PRIVATE
            : f.cacheControl;
      if (cc !== null) headers["Cache-Control"] = cc;
      const signedIn = cookie.startsWith("ai_digest_session=") && cookie !== "ai_digest_session=bogus";
      return void res.writeHead(200, headers).end(signedIn ? "<h1>Przegląd</h1>" : landing);
    }
    if (req.url === "/items") return void res.writeHead(307, { Location: "/login?next=%2Fitems" }).end();
    if (req.url === "/fonts/a.woff2") return void res.end("font");
    if (req.url?.endsWith(".css")) return void res.end('@font-face{src:url("/fonts/a.woff2")}');
    res.end('<a>Wróć do czytelni</a><link rel="stylesheet" href="/_next/static/chunks/stale-build.css">');
  });
}

/** Runs the smoke of a hermetic copy against a fake server already listening (the reuse branch). */
async function smokeReused(f: Fixture) {
  const root = mkdtempSync(join(tmpdir(), "portal-local-"));
  mkdirSync(join(root, "scripts"));
  mkdirSync(join(root, ".next", "standalone"), { recursive: true });
  mkdirSync(join(root, ".next", "static", "chunks"), { recursive: true });
  writeFileSync(join(root, ".next", "standalone", "server.js"), "");
  copyFileSync(SCRIPT, join(root, "scripts", "portal-local.sh"));
  const server = fakePortal(f);
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const port = (server.address() as { port: number }).port;
  try {
    const child = spawn("bash", [join(root, "scripts", "portal-local.sh"), "smoke", String(port)]);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    const code = await new Promise<number | null>((done) => child.on("close", done));
    return { code, stdout, stderr, port };
  } finally {
    server.close();
    rmSync(root, { recursive: true, force: true });
  }
}

describe("portal-local.sh smoke reuse", () => {
  it("refuses a reused server whose stylesheet is not in this build, and skips the session branch", async () => {
    const r = await smokeReused({});
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("PASS: / renders the landing");
    expect(r.stdout).toContain("SKIP: session branch (portal not started by this smoke)");
    expect(r.stdout).toContain("PASS: /items redirects to /login");
    expect(r.stdout).toContain("PASS: /login renders Wróć do czytelni");
    expect(r.stderr).toContain(`portal-local: port ${r.port} serves another build`);
  });

  it("fails when the landing has only >Zaloguj< and not the exact login link", async () => {
    const r = await smokeReused({ landing: `<span>Zaloguj</span>${H1}` });
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("FAIL: GET / does not render the login link");
  });

  it("fails when the landing has no h1", async () => {
    const r = await smokeReused({ landing: NEEDLE });
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("FAIL: GET / does not render <h1>Mniej szumu");
  });

  it.each([
    "public, max-age=60",
    "private, no-store, max-age=60",
    "private, no-store, s-maxage=60",
    "private",
    "no-store",
  ])("fails on the shared-cache-unsafe Cache-Control %s", async (cacheControl) => {
    const r = await smokeReused({ cacheControl });
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("FAIL: GET / Cache-Control is not private, no-store");
  });

  it("accepts the value Next serves: private, no-cache, no-store, max-age=0, must-revalidate", async () => {
    const r = await smokeReused({ cacheControl: "private, no-cache, no-store, max-age=0, must-revalidate" });
    expect(r.stdout).toContain("PASS: / renders the landing");
  });

  it("fails when HEAD / lacks the header", async () => {
    const r = await smokeReused({ headCacheControl: null });
    expect(r.code).toBe(1);
    expect(r.stdout).toContain("FAIL: HEAD / Cache-Control is not private, no-store");
  });
});

describe("portal-local.sh smoke session branch", () => {
  const freePort = () =>
    new Promise<number>((ok) => {
      const s = createNetServer();
      s.listen(0, "127.0.0.1", () => {
        const p = (s.address() as { port: number }).port;
        s.close(() => ok(p));
      });
    });

  it("starts the server with a temp root and the loopback URL and no mail name, and never prints the session", async () => {
    const root = mkdtempSync(join(tmpdir(), "portal-local-"));
    mkdirSync(join(root, "scripts"));
    mkdirSync(join(root, "bin"));
    mkdirSync(join(root, ".next", "standalone"), { recursive: true });
    mkdirSync(join(root, ".next", "static"), { recursive: true });
    writeFileSync(join(root, ".next", "standalone", "server.js"), "");
    for (const name of ["node_modules", "src", "package.json", "tsconfig.json"])
      symlinkSync(resolve(name), join(root, name));
    copyFileSync(SCRIPT, join(root, "scripts", "portal-local.sh"));
    // The stub `node` records the server's environment, then runs the fake portal in its place; tsx still gets real node.
    const port = await freePort();
    const stubServer = join(root, "fake-server.mjs");
    writeFileSync(
      stubServer,
      `import { createServer } from "node:http";
import { appendFileSync } from "node:fs";
const NEEDLE = ${JSON.stringify(NEEDLE)}, H1 = ${JSON.stringify(H1)};
createServer((req, res) => {
  const cookie = String(req.headers.cookie ?? "");
  if (cookie) appendFileSync(${JSON.stringify(join(root, "cookies.txt"))}, cookie + "\\n");
  if (req.url === "/api/health") return void res.end("ok");
  if (req.url === "/api/health/ready") return void res.writeHead(503).end("ready=no\\n");
  if (req.url === "/") {
    const signedIn = cookie.startsWith("ai_digest_session=") && cookie !== "ai_digest_session=bogus";
    return void res.writeHead(200, { "Cache-Control": "private, no-store" }).end(signedIn ? "<h1>Przegląd</h1>" : NEEDLE + H1);
  }
  if (req.url === "/items") return void res.writeHead(307, { Location: "/login?next=%2Fitems" }).end();
  if (req.url === "/fonts/a.woff2") return void res.end("font");
  if (req.url.endsWith(".css")) return void res.end('@font-face{src:url("/fonts/a.woff2")}');
  res.end('<a>Wróć do czytelni</a><link rel="stylesheet" href="/_next/static/chunks/x.css">');
}).listen(Number(process.env.PORT), "127.0.0.1");
`,
    );
    writeFileSync(
      join(root, "bin", "node"),
      `#!/bin/bash\nif [ "\${1:-}" = server.js ]; then env > "${join(root, "env.txt")}"; exec "${process.execPath}" "${stubServer}"; fi\nexec "${process.execPath}" "$@"\n`,
      { mode: 0o755 },
    );
    try {
      const child = spawn("bash", [join(root, "scripts", "portal-local.sh"), "smoke", String(port)], {
        env: {
          ...process.env,
          PATH: `${join(root, "bin")}:${process.env.PATH}`,
          SMTP_HOST: "h.example",
          MAIL_TO: "x@example.invalid",
          PORTAL_LOGIN_EMAIL: "y@example.invalid",
          AI_DIGEST_ROOT: "/nonexistent-root",
        },
      });
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      await new Promise<number | null>((done) => child.on("close", done));
      const out = stdout + stderr;
      expect(out).toContain("PASS: a bogus session gets the landing");
      expect(out).toContain("PASS: a valid session skips the landing");
      expect(out).toContain("PASS: font 200");
      expect(out).toContain("portal-local: ok");
      const env = Object.fromEntries(
        readFileSync(join(root, "env.txt"), "utf8")
          .split("\n")
          .filter((l) => l.includes("="))
          .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
      );
      expect(env.AI_DIGEST_ROOT?.startsWith(tmpdir()) || env.AI_DIGEST_ROOT?.startsWith("/private")).toBe(true);
      expect(env.AI_DIGEST_ROOT).not.toBe("/nonexistent-root");
      expect(env.PORTAL_PUBLIC_URL).toBe(`http://127.0.0.1:${port}/`);
      for (const name of Object.keys(env)) expect(name).not.toMatch(/^(SMTP_|MAIL_|PORTAL_LOGIN_EMAIL$)/);
      const cookies = readFileSync(join(root, "cookies.txt"), "utf8").split("\n").filter(Boolean);
      const token = cookies.map((c) => c.replace("ai_digest_session=", "")).find((c) => c !== "bogus");
      expect(token).toBeTruthy();
      expect(out).not.toContain(token!);
      expect(existsSync(env.AI_DIGEST_ROOT!)).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 60_000);
});
