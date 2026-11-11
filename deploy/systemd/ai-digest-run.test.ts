// Root wrapper `ai-digest-run`, spawned through /bin/bash (Bash 3.2 on macOS) in dry-run mode with stub binaries
// (docker, flock, timeout, journalctl, systemctl, date) on PATH and a temp dir as the server root. Never the real /opt.
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const WRAPPER = resolve("deploy/systemd/ai-digest-run.sh");
const OPS_ROOT = resolve("deploy/ops/ad-ops-root");
const SHA = "0123456789abcdef0123456789abcdef01234567";
const OTHER_SHA = "fedcba9876543210fedcba9876543210fedcba98";
const IMAGE = "ghcr.io/vince307/ai-digest";
const PROXY = "http://pxuser:pxsecret99@proxy.example.com:3128";
const SECRETS_MARK = "SMTP_PASS=top-secret-mail-pass";
const INVOCATION = "0123456789abcdef0123456789abcdef";

let dir: string;
let appDir: string;
let stubBin: string;
let log: string;

function stub(name: string, body: string) {
  writeFileSync(join(stubBin, name), `#!/bin/bash\n${body}\n`);
  chmodSync(join(stubBin, name), 0o755);
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ai-digest-run-test-"));
  appDir = join(dir, "app");
  stubBin = join(dir, "bin");
  log = join(dir, "stub.log");
  mkdirSync(stubBin);
  // docker stub: logs argv; `run` logs STEP <step> (the word after the image) and ENVFILE <step> <basename> per
  // --env-file, copies a proxy env-file to $STUB_DIR/proxy-env-<step>, copies stdin of `-i` runs to
  // $STUB_DIR/stdin-<step>, exits STUB_EXIT_<step> (dashes as underscores, default 0).
  stub(
    "docker",
    [
      'echo "DOCKER $*" >>"$STUB_LOG"',
      'case "$1" in',
      "  image)",
      '    if [[ "$2" == inspect ]]; then',
      '      if [[ -n "${STUB_IMAGE_MISSING:-}" ]]; then echo "Error: No such image: x" >&2; exit 1; fi',
      "      exit 0",
      "    fi",
      '    if [[ "$2" == ls ]]; then printf \'%s\' "${STUB_IMAGE_LS:-}"; exit 0; fi',
      "    exit 0 ;;",
      "  rm) exit 0 ;;",
      "  run)",
      '    step=""; prev=""; seen=""; interactive=""',
      '    for a in "$@"; do',
      '      if [[ "$a" == "-i" ]]; then interactive=1; fi',
      '      if [[ "$prev" == --env-file ]]; then',
      '        base="$(basename "$a")"; echo "ENVFILE@@$base" >>"$STUB_DIR/envfiles.tmp"',
      '        if [[ "$base" == .run-env.* ]]; then cp "$a" "$STUB_DIR/proxy-env-copy"; fi',
      "      fi",
      '      if [[ -n "$seen" && -z "$step" ]]; then step="$a"; fi',
      '      if [[ "$a" == ghcr.io/* ]]; then seen=1; fi',
      '      prev="$a"',
      "    done",
      '    echo "STEP $step" >>"$STUB_LOG"',
      '    if [[ -f "$STUB_DIR/envfiles.tmp" ]]; then',
      '      while IFS= read -r l; do echo "ENVFILE $step ${l#ENVFILE@@}" >>"$STUB_LOG"; done <"$STUB_DIR/envfiles.tmp"',
      '      rm -f "$STUB_DIR/envfiles.tmp"',
      "    fi",
      '    if [[ -n "$interactive" ]]; then cat >"$STUB_DIR/stdin-$step"; fi',
      '    name="STUB_EXIT_${step//-/_}"',
      '    echo "container $step output"',
      '    exit "${!name:-0}" ;;',
      "esac",
      "exit 0",
    ].join("\n"),
  );
  stub("flock", 'echo "FLOCK $*" >>"$STUB_LOG"\nexit "${STUB_FLOCK_EXIT:-0}"');
  stub("timeout", 'echo "TIMEOUT $*" >>"$STUB_LOG"\nshift 2\nexec "$@"');
  stub("date", 'echo "${STUB_WEEKDAY:-5}"');
  stub(
    "journalctl",
    'echo "JOURNALCTL $*" >>"$STUB_LOG"\nfor i in $(seq 1 ${STUB_JOURNAL_LINES:-3}); do echo "journal line $i"; done',
  );
  stub(
    "systemctl",
    [
      'echo "SYSTEMCTL $*" >>"$STUB_LOG"',
      'case "$1" in is-enabled) echo "${STUB_ENABLED:-enabled}" ;; is-active) echo "${STUB_ACTIVE:-active}" ;; esac',
      "exit 0",
    ].join("\n"),
  );
});
beforeEach(() => {
  rmSync(appDir, { recursive: true, force: true });
  mkdirSync(join(appDir, "root"), { recursive: true });
  writeFileSync(join(appDir, "deploy.env"), `APP_TAG=${SHA}\n`);
  writeFileSync(join(appDir, "secrets.env"), `${SECRETS_MARK}\n`);
  writeFileSync(log, "");
  for (const f of readdirSync(dir)) {
    if (f.startsWith("proxy-env") || f.startsWith("stdin-") || f === "envfiles.tmp") rmSync(join(dir, f), { force: true });
  }
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function wrap(args: string[], env: Record<string, string> = {}) {
  writeFileSync(log, "");
  rmSync(join(dir, "envfiles.tmp"), { force: true });
  const r = spawnSync("/bin/bash", [WRAPPER, ...args], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      AI_DIGEST_RUN_DRY_RUN: "1",
      AI_DIGEST_RUN_APP_DIR: appDir,
      AI_DIGEST_RUN_TEST_PATH: stubBin,
      STUB_LOG: log,
      STUB_DIR: dir,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  const text = readFileSync(log, "utf8");
  const lines = text.split("\n").filter(Boolean);
  return {
    code: r.status,
    out: r.stdout,
    err: r.stderr,
    log: text,
    steps: lines.filter((l) => l.startsWith("STEP ")).map((l) => l.slice(5)),
    runs: lines.filter((l) => l.startsWith("DOCKER run ")),
    envfiles: lines.filter((l) => l.startsWith("ENVFILE ")).map((l) => l.slice(8)),
  };
}

function runFor(r: ReturnType<typeof wrap>, step: string): string {
  const line = r.runs.find((l) => l.includes(`${IMAGE}:`) && l.split(" ").includes(step) && l.includes(`ai-digest-run-${step}`));
  expect(line, `docker run for ${step}`).toBeDefined();
  return line as string;
}

function writeProxy(value: string) {
  const f = join(appDir, "transcript-proxy");
  writeFileSync(f, `${value}\n`);
  chmodSync(f, 0o600);
}

function fnBody(path: string, name: string): string {
  const m = new RegExp(`^${name}\\(\\) \\{\\n[\\s\\S]*?\\n\\}$`, "m").exec(readFileSync(path, "utf8"));
  expect(m, `${name} in ${path}`).not.toBeNull();
  return (m as RegExpExecArray)[0];
}

describe("ai-digest-run daily", () => {
  it("runs fetch, transcripts, summarise in order, each with the full hardened flag set and the tag from deploy.env", () => {
    const r = wrap(["daily"]);
    expect(r.code).toBe(0);
    expect(r.steps).toEqual(["fetch", "transcripts", "summarise"]);
    const timeouts: Record<string, string> = { fetch: "900", transcripts: "3600", summarise: "3600" };
    for (const step of r.steps) {
      const line = runFor(r, step);
      for (const flag of [
        `--rm --name ai-digest-run-${step} --pull never --read-only`,
        "--tmpfs /tmp:rw,exec,nosuid,nodev,size=256m",
        "--tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000",
        "--cap-drop ALL --security-opt no-new-privileges --memory 2g --pids-limit 512",
        "-e CLAUDE_CONFIG_DIR=/home/node/.claude",
        "-e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1",
        `-v ${appDir}/root:/srv/ai-digest`,
        `${IMAGE}:${SHA} ${step}`,
      ]) {
        expect(line, `${step}: ${flag}`).toContain(flag);
      }
      expect(r.log).toContain(`TIMEOUT --kill-after=30 ${timeouts[step]} docker run`);
    }
    expect(r.log).toContain("FLOCK -w 1800");
  });

  it("every step runs whatever an earlier step exited; the final exit is the worst", () => {
    const a = wrap(["daily"], { STUB_EXIT_fetch: "1" });
    expect(a.steps).toEqual(["fetch", "transcripts", "summarise"]);
    expect(a.code).toBe(1);
    const b = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_EXIT_summarise: "2" });
    expect(b.steps).toEqual(["fetch", "transcripts", "summarise"]);
    expect(b.code).toBe(2);
  });

  it("a timed-out step's container is removed before the next step starts", () => {
    for (const code of ["124", "137"]) {
      const r = wrap(["daily"], { STUB_EXIT_transcripts: code });
      expect(r.steps).toEqual(["fetch", "transcripts", "summarise"]);
      expect(r.code).toBe(2);
      const lines = r.log.split("\n");
      const after = lines.slice(lines.indexOf("STEP transcripts"));
      const rm = after.indexOf("DOCKER rm -f ai-digest-run-transcripts");
      expect(rm, `rm after a ${code}`).toBeGreaterThan(0);
      expect(rm).toBeLessThan(after.indexOf("STEP summarise"));
    }
    const ok = wrap(["daily"], { STUB_EXIT_transcripts: "1" });
    const okLines = ok.log.split("\n");
    expect(okLines.slice(okLines.indexOf("STEP transcripts")).indexOf("DOCKER rm -f ai-digest-run-transcripts")).toBe(-1);
  });

  it("passes the proxy env-file only to transcripts; the file holds the five lines and is gone afterwards", () => {
    writeProxy(PROXY);
    const r = wrap(["daily"]);
    expect(r.code).toBe(0);
    const proxied = r.envfiles.filter((e) => e.includes(".run-env."));
    expect(proxied).toHaveLength(1);
    expect(proxied[0]).toMatch(/^transcripts \.run-env\./);
    for (const step of ["fetch", "summarise"]) expect(runFor(r, step)).not.toContain(".run-env.");
    const copy = readFileSync(join(dir, "proxy-env-copy"), "utf8");
    expect(copy).toBe(
      `HTTPS_PROXY=${PROXY}\nHTTP_PROXY=${PROXY}\nNO_PROXY=localhost,127.0.0.1\nNODE_USE_ENV_PROXY=1\nNODE_OPTIONS=--disable-warning=UNDICI-EHPA\n`,
    );
    expect(readdirSync(appDir).filter((f) => f.startsWith(".run-env."))).toEqual([]);
    expect(r.log + r.out + r.err).not.toContain("pxsecret99");
  });

  it("proxy none: no proxy env-file; proxy invalid: transcripts skipped with a reason, the others run, exit 3", () => {
    const none = wrap(["daily"]);
    expect(none.envfiles.some((e) => e.includes(".run-env."))).toBe(false);
    writeProxy("http://8.8.8.8:3128");
    const bad = wrap(["daily"]);
    expect(bad.steps).toEqual(["fetch", "summarise"]);
    expect(bad.code).toBe(3);
    expect(bad.out + bad.err).toMatch(/step=transcripts skipped.*transcript-proxy/);
    expect(bad.log + bad.out + bad.err).not.toContain("8.8.8.8");
  });

  it("secrets.env goes only to fetch, summarise, send and notify-failure", () => {
    const d = wrap(["daily"]);
    expect(d.envfiles.filter((e) => e.endsWith("secrets.env")).map((e) => e.split(" ")[0])).toEqual(["fetch", "summarise"]);
    const f = wrap(["friday"]);
    expect(f.envfiles.filter((e) => e.endsWith("secrets.env")).map((e) => e.split(" ")[0])).toEqual(["send"]);
    const c = wrap(["check"]);
    expect(c.envfiles).toEqual([]);
    const a = wrap(["alert", "ai-digest-daily.service"], { MONITOR_INVOCATION_ID: INVOCATION });
    expect(a.envfiles.map((e) => e.split(" ")[0])).toEqual(["notify-failure"]);
    expect(d.log + f.log + c.log + a.log).not.toContain("top-secret-mail-pass");
  });

  it("deletes leftover .run-env files of a killed run under the lock", () => {
    writeFileSync(join(appDir, ".run-env.x"), "HTTPS_PROXY=old\n");
    wrap(["daily"]);
    expect(existsSync(join(appDir, ".run-env.x"))).toBe(false);
  });

  it("prints identity lines: start with the tag, one line per step, a final exit line", () => {
    const r = wrap(["daily"], { STUB_EXIT_fetch: "1" });
    const lines = r.out.split("\n");
    expect(lines).toContain(`run: mode=daily app_tag=${SHA} start`);
    expect(lines.filter((l) => /^run: mode=daily step=\w+ exit=\d+ seconds=\d+$/.test(l)).map((l) => l.split(" ")[2])).toEqual([
      "step=fetch",
      "step=transcripts",
      "step=summarise",
    ]);
    expect(lines).toContain("run: mode=daily step=fetch exit=1 seconds=0");
    expect(lines.filter(Boolean).pop()).toBe("run: mode=daily exit=1");
  });
});

describe("ai-digest-run friday", () => {
  it("runs build-digest then send with no argument, under the long lock", () => {
    const r = wrap(["friday"]);
    expect(r.code).toBe(0);
    expect(r.steps).toEqual(["build-digest", "send"]);
    expect(runFor(r, "send")).toMatch(new RegExp(`${IMAGE}:${SHA} send$`));
    expect(r.log).toContain("FLOCK -w 4800");
  });

  it("build exit 1 still sends; build exit 2 skips send and exits 2", () => {
    const a = wrap(["friday"], { STUB_EXIT_build_digest: "1" });
    expect(a.steps).toEqual(["build-digest", "send"]);
    expect(a.code).toBe(1);
    const b = wrap(["friday"], { STUB_EXIT_build_digest: "2" });
    expect(b.steps).toEqual(["build-digest"]);
    expect(b.code).toBe(2);
  });

  it("started Monday to Thursday it only prints a missed line and exits 1; Saturday still runs", () => {
    const m = wrap(["friday"], { STUB_WEEKDAY: "1" });
    expect(m.code).toBe(1);
    expect(m.out).toContain("run: mode=friday missed:");
    expect(m.log).not.toContain("DOCKER");
    expect(wrap(["friday"], { STUB_WEEKDAY: "6" }).steps).toEqual(["build-digest", "send"]);
  });
});

describe("ai-digest-run check", () => {
  it("prints the two timer lines, runs check-sent without a secrets env-file, exit = its exit", () => {
    const r = wrap(["check"], { STUB_EXIT_check_sent: "1", STUB_ENABLED: "disabled", STUB_ACTIVE: "inactive" });
    expect(r.steps).toEqual(["check-sent"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("run: timer=ai-digest-daily.timer enabled=disabled active=inactive");
    expect(r.out).toContain("run: timer=ai-digest-friday.timer enabled=disabled active=inactive");
    expect(r.envfiles).toEqual([]);
    expect(r.log).not.toContain("FLOCK");
    expect(wrap(["check"]).code).toBe(0);
  });

  it("started Monday to Thursday: missed line, no docker call, exit 1", () => {
    const r = wrap(["check"], { STUB_WEEKDAY: "3" });
    expect(r.code).toBe(1);
    expect(r.out).toContain("run: mode=check missed:");
    expect(r.log).not.toContain("DOCKER");
  });
});

describe("ai-digest-run alert", () => {
  it("reads the failed invocation's journal and pipes its last 500 lines to notify-failure on stdin", () => {
    const r = wrap(["alert", "ai-digest-daily.service"], {
      MONITOR_INVOCATION_ID: INVOCATION,
      MONITOR_EXIT_STATUS: "1",
      STUB_JOURNAL_LINES: "700",
    });
    expect(r.code).toBe(0);
    expect(r.log).toContain(`JOURNALCTL _SYSTEMD_INVOCATION_ID=${INVOCATION} -o cat --no-pager`);
    const line = runFor(r, "notify-failure");
    expect(line).toContain(" -i ");
    expect(line).toContain("notify-failure --unit ai-digest-daily.service --status 1");
    expect(line).not.toContain("/srv/ai-digest");
    const stdin = readFileSync(join(dir, "stdin-notify-failure"), "utf8").trimEnd().split("\n");
    expect(stdin).toHaveLength(500);
    expect(stdin[499]).toBe("journal line 700");
    expect(r.log).not.toContain("FLOCK");
  });

  it("names the mail container after the failed unit, so two alerts never remove each other's container", () => {
    const a = wrap(["alert", "ai-digest-daily.service"]);
    expect(runFor(a, "notify-failure")).toContain("--name ai-digest-run-notify-failure-ai-digest-daily ");
    expect(a.log).toContain("DOCKER rm -f ai-digest-run-notify-failure-ai-digest-daily");
    const b = wrap(["alert", "ai-digest-check.service"]);
    expect(runFor(b, "notify-failure")).toContain("--name ai-digest-run-notify-failure-ai-digest-check ");
  });

  it("without MONITOR_INVOCATION_ID it falls back to the unit's recent journal and says so", () => {
    const r = wrap(["alert", "ai-digest-friday.service"]);
    expect(r.log).toContain("JOURNALCTL -u ai-digest-friday.service --since -6h -n 300 -o cat --no-pager");
    expect(r.out).toMatch(/run: mode=alert .*MONITOR_INVOCATION_ID/);
    expect(runFor(r, "notify-failure")).toContain("--status unknown");
  });

  it.each([[["alert", "evil.service"]], [["alert"]], [["alert", "ai-digest-daily.service", "x"]], [["alert", "ai-digest-alert@x.service"]]])(
    "refuses %j with exit 2 and no docker call",
    (args) => {
      const r = wrap(args);
      expect(r.code).toBe(2);
      expect(r.log).not.toContain("DOCKER");
    },
  );

  it("falls back to the newest local image when APP_TAG is invalid or its image is absent; no local image: exit 3, no mail", () => {
    writeFileSync(join(appDir, "deploy.env"), "APP_TAG=not-a-sha\n");
    const a = wrap(["alert", "ai-digest-daily.service"], { STUB_IMAGE_LS: `latest\n${OTHER_SHA}\n${SHA}\n` });
    expect(a.out).toContain(`run: mode=alert fallback image=${OTHER_SHA} (`);
    expect(runFor(a, "notify-failure")).toContain(`${IMAGE}:${OTHER_SHA} notify-failure`);
    writeFileSync(join(appDir, "deploy.env"), `APP_TAG=${SHA}\n`);
    const b = wrap(["alert", "ai-digest-daily.service"], { STUB_IMAGE_MISSING: "1", STUB_IMAGE_LS: `${OTHER_SHA}\n` });
    expect(b.out).toContain(`fallback image=${OTHER_SHA}`);
    expect(b.steps).toEqual(["notify-failure"]);
    const c = wrap(["alert", "ai-digest-daily.service"], { STUB_IMAGE_MISSING: "1", STUB_IMAGE_LS: "" });
    expect(c.code).toBe(3);
    expect(c.steps).toEqual([]);
  });
});

describe("ai-digest-run refusals and invariants", () => {
  it("deploy.env missing or APP_TAG not 40 hex: exit 3, no engine container", () => {
    writeFileSync(join(appDir, "deploy.env"), "APP_TAG=abc\n");
    expect(wrap(["daily"]).code).toBe(3);
    rmSync(join(appDir, "deploy.env"));
    const r = wrap(["daily"]);
    expect(r.code).toBe(3);
    expect(r.steps).toEqual([]);
  });

  it("secrets.env missing, a busy lock or an absent image: exit 3 and no step runs", () => {
    rmSync(join(appDir, "secrets.env"));
    const s = wrap(["daily"]);
    expect([s.code, s.steps]).toEqual([3, []]);
    writeFileSync(join(appDir, "secrets.env"), `${SECRETS_MARK}\n`);
    const l = wrap(["daily"], { STUB_FLOCK_EXIT: "1" });
    expect([l.code, l.steps]).toEqual([3, []]);
    expect(l.out).toContain("run: mode=daily lock busy");
    const i = wrap(["daily"], { STUB_IMAGE_MISSING: "1" });
    expect([i.code, i.steps]).toEqual([3, []]);
  });

  it("repeat-safety: no docker argv carries --force, a week label or a send argument, in any mode", () => {
    const all = [wrap(["daily"]), wrap(["friday"]), wrap(["check"]), wrap(["alert", "ai-digest-check.service"])];
    for (const r of all) {
      for (const line of r.runs) {
        expect(line).not.toContain("--force");
        expect(line).not.toMatch(/\d{4}-W\d{2}/);
        expect(line).not.toMatch(/ send \S/);
      }
    }
  });

  it("an unknown mode, no mode or an extra argument prints usage and exits 2", () => {
    for (const args of [["weekly"], [], ["daily", "x"], ["friday", "x"]]) {
      const r = wrap(args);
      expect(r.code, args.join(" ")).toBe(2);
      expect(r.log).not.toContain("DOCKER");
    }
  });

  it("read_tag and read_proxy_file are byte-identical to the copies in ad-ops-root", () => {
    for (const name of ["read_tag", "read_proxy_file"]) {
      expect(fnBody(WRAPPER, name)).toBe(fnBody(OPS_ROOT, name));
    }
  });
});
