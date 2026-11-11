import { spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * End to end, offline: the real CLI (`tsx src/core/cli.ts probe-transcripts`) in a child process whose only way
 * out is a fake CONNECT proxy that answers every tunnel with 403. A guard child runs first with the same env and
 * must show up at the proxy; if it does not, the probe child is never spawned, so a broken proxy switch can never
 * reach a real host.
 */

const REPO = resolve(__dirname, "../../..");
const SECRET = "s3cret-value";
const CAUSE = "fetch failed: Request was cancelled.";

interface Seen {
  target: string;
  auth: boolean;
}

let proxy: Server;
let port: number;
const seen: Seen[] = [];
let tmp: string;

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), "ad-proxy-test-"));
  proxy = createServer((_req, res) => {
    res.writeHead(403).end();
  });
  proxy.on("connect", (req, socket) => {
    seen.push({ target: req.url ?? "", auth: Boolean(req.headers["proxy-authorization"]) });
    socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
  });
  await new Promise<void>((ok) => proxy.listen(0, "127.0.0.1", ok));
  port = (proxy.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise<void>((done) => proxy.close(() => done()));
  proxy.closeAllConnections();
  rmSync(tmp, { recursive: true, force: true });
});

/** Parent env minus every spelling of the proxy variables, plus the one proxy environment of the plan. */
function childEnv(opts: { switchOn: boolean }): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (/_proxy$/i.test(k) || k === "NODE_USE_ENV_PROXY" || k === "NODE_OPTIONS") continue;
    env[k] = v;
  }
  const value = `http://probe:${SECRET}@127.0.0.1:${port}`;
  env.HTTPS_PROXY = value;
  env.HTTP_PROXY = value;
  env.NO_PROXY = "localhost,127.0.0.1";
  if (opts.switchOn) env.NODE_USE_ENV_PROXY = "1";
  env.NODE_OPTIONS = "--disable-warning=UNDICI-EHPA";
  return env;
}

function run(cmd: string, args: string[], env: Record<string, string | undefined>, cwd: string, timeoutMs: number) {
  return new Promise<{ code: number | null; out: string; err: string }>((done) => {
    const child = spawn(cmd, args, { env: env as NodeJS.ProcessEnv, cwd, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (c: Buffer) => (out += c));
    child.stderr.on("data", (c: Buffer) => (err += c));
    const timer = setTimeout(() => child.kill("SIGKILL"), timeoutMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      done({ code, out, err });
    });
  });
}

/** The guard: a fetch to an unresolvable host must arrive at the fake proxy, proving the env switch works. */
async function guard(env: Record<string, string | undefined>): Promise<boolean> {
  const before = seen.length;
  await run(
    process.execPath,
    ["-e", "fetch('https://proxy-guard.invalid/').catch(() => {})"],
    env,
    tmp,
    15_000,
  );
  return seen.slice(before).some((s) => s.target === "proxy-guard.invalid:443");
}

describe("the probe through a proxy given by the environment", () => {
  it("guard: without NODE_USE_ENV_PROXY the guard sees no tunnel and the probe is not spawned", async () => {
    expect(await guard(childEnv({ switchOn: false }))).toBe(false);
  }, 30_000);

  it("both mechanisms use the proxy, report proxy=set, and never print the proxy value", async () => {
    const env = childEnv({ switchOn: true });
    // Guard first: no probe child unless the proxy demonstrably catches a request.
    const guarded = await guard(env);
    expect(guarded, "guard fetch did not reach the fake proxy; probe child not spawned").toBe(true);

    const bin = join(tmp, "bin");
    const record = join(tmp, "ytdlp-record.txt");
    const { mkdirSync } = await import("node:fs");
    mkdirSync(bin);
    const stub = join(bin, "yt-dlp");
    writeFileSync(
      stub,
      `#!/bin/sh\nprintf 'HTTPS_PROXY=%s\\nARGV=%s\\n' "$HTTPS_PROXY" "$*" >> "${record}"\necho 'ERROR: Unable to connect to proxy' >&2\nexit 1\n`,
    );
    chmodSync(stub, 0o755);
    env.PATH = `${bin}:${process.env.PATH}`;

    const before = seen.length;
    const res = await run(join(REPO, "node_modules/.bin/tsx"), [join(REPO, "src/core/cli.ts"), "probe-transcripts"], env, tmp, 60_000);
    const all = `${res.out}\n${res.err}`;

    expect(res.code).toBe(1);
    expect(res.out.split("\n")[0]).toMatch(/proxy=set$/);
    const rows = res.out.split("\n").filter((l) => l.startsWith("video=") && l.includes("mechanism=youtube-transcript"));
    expect(rows).toHaveLength(4);
    for (const r of rows) {
      expect(r).toContain("result=error");
      expect(r).toContain(CAUSE);
      expect(r).toContain("403");
    }
    expect(res.out).not.toContain("result=blocked");

    const tunnels = seen.slice(before).filter((s) => s.target === "www.youtube.com:443");
    expect(tunnels.length).toBeGreaterThanOrEqual(4);
    expect(tunnels.every((s) => s.auth)).toBe(true);

    const rec = readFileSync(record, "utf8");
    expect(rec).toContain(`HTTPS_PROXY=http://probe:${SECRET}@127.0.0.1:${port}`);
    expect(rec).not.toMatch(/ARGV=.*(--proxy|\s-v\b)/);

    expect(all).not.toContain(SECRET);
    expect(all).not.toContain(`127.0.0.1:${port}`);
    expect(res.err).not.toContain("UNDICI-EHPA");
  }, 120_000);
});
