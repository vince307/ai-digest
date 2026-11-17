// portal-local.sh usage, the standalone .env removal and the stale-reuse refusal: the serving itself is proven by
// `portal-local.sh smoke 3100` in the phase gate.
import { spawn, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
  function serveEnv(extra: Record<string, string>): { env: Record<string, string>; configDirExists: boolean; status: number | null } {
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
      const env = Object.fromEntries(lines.filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
      return { env, configDirExists: env.CLAUDE_CONFIG_DIR ? existsSync(env.CLAUDE_CONFIG_DIR) : true, status: r.status };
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

describe("portal-local.sh smoke reuse", () => {
  it("refuses a reused server whose stylesheet is not in this build", async () => {
    // A hermetic copy of the script with a stub build: nothing is started, only the reuse branch is exercised.
    const root = mkdtempSync(join(tmpdir(), "portal-local-"));
    mkdirSync(join(root, "scripts"));
    mkdirSync(join(root, ".next", "standalone"), { recursive: true });
    mkdirSync(join(root, ".next", "static", "chunks"), { recursive: true });
    writeFileSync(join(root, ".next", "standalone", "server.js"), "");
    copyFileSync(SCRIPT, join(root, "scripts", "portal-local.sh"));
    const server: Server = createServer((req, res) => {
      if (req.url === "/api/health") return void res.end("ok");
      if (req.url === "/api/health/ready") return void res.writeHead(503).end("ready=no\n");
      if (req.url === "/") return void res.writeHead(200, { "Cache-Control": "private, no-store" }).end("<a>Zaloguj</a>");
      if (req.url === "/items") return void res.writeHead(307, { Location: "/login?next=%2Fitems" }).end();
      res.end('<a>Wróć do czytelni</a><link rel="stylesheet" href="/_next/static/chunks/stale-build.css">');
    });
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
    const port = (server.address() as { port: number }).port;
    try {
      const child = spawn("bash", [join(root, "scripts", "portal-local.sh"), "smoke", String(port)]);
      let stdout = "";
      let stderr = "";
      child.stdout.on("data", (d) => (stdout += d));
      child.stderr.on("data", (d) => (stderr += d));
      const code = await new Promise<number | null>((done) => child.on("close", done));
      expect(code).toBe(1);
      expect(stdout).toContain("PASS: / renders the landing");
      expect(stdout).toContain("PASS: /items redirects to /login");
      expect(stdout).toContain("PASS: /login renders Wróć do czytelni");
      expect(stderr).toContain(`portal-local: port ${port} serves another build`);
    } finally {
      server.close();
      rmSync(root, { recursive: true, force: true });
    }
  });
});
