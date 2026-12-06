// Root wrapper `ai-digest-run`, spawned through /bin/bash (Bash 3.2 on macOS) in dry-run mode with stub binaries
// (docker, flock, timeout, journalctl, systemctl, date) on PATH and a temp dir as the server root. Never the real /opt.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { lstatSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../../src/core/db/open";
import { runBackup } from "../../src/core/run-backup";
import { CHECK_SENTENCE, FRIDAY_SENTENCE } from "../../src/core/run-notify-failure";
import {
  ID_EXAMPLE,
  LOG_MAX_BYTES,
  MANUAL_PATH_FIXTURES,
  NOT_PICKED_UP_SECONDS,
  REASONS,
  REQUEST_NAME,
  STATES,
  STATE_FIXTURES,
  logEndLine,
  logStartLine,
  truncationLine,
} from "../manual-fixtures";
import {
  ADVISORY_REASONS,
  PORTAL_ERROR_EREs,
  DAILY_ALERT_LINE_RE,
  FRIDAY_REASONS_LINE_RE,
  CHECK_REASONS_LINE_RE,
  NEW_IMAGE_LINES,
  OLD_IMAGE_LINES,
  RECIPIENTS_STORE_ERE,
  RECIPIENTS_STORE_ERE_PREVIOUS,
  PRE_S09_SEND_LINES,
  NEW_SENT_LINES,
  EDITION_BUILD_SKIPPED_LINE,
  NO_ROOT_SEND_LINE,
  SENT_REJECTED_ERE,
  SENT_REJECTED_ERE_PREVIOUS,
  SUMMARISE_SETTINGS_ERE_PREVIOUS,
  SUMMARISE_SETTINGS_WORD_ERE,
  SUMMARISE_VERDICT_WINDOW_ERE,
  SUMMARISE_EXHAUSTED_ERE,
  BUILD_SKIPPED_ERE,
  SETTINGS_HEADERS,
  CHECK_ORPHANED_ERE,
  FRIDAY_OUTCOME_EREs,
  FRIDAY_OUTCOME_LINES,
  NEWSLETTER_SEND_ERE,
  NEWSLETTER_OUTCOME_ERE,
  NEWSLETTER_HELD_ERE,
  NEWSLETTER_DEAD_ERE,
  NEWSLETTER_STORE_ERE,
  NEWSLETTER_USAGE_PREDATES,
  NEWSLETTER_CHECK_ERE,
  NEWSLETTER_CHECK_PREDATES_ERE,
} from "../engine-line-fixtures";
import { NO_CHAT, NO_DEMO, NO_M3, NO_STORES, READINESS_FIXTURES } from "../readiness-fixtures";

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
      "  inspect)",
      '    if [[ -n "${STUB_NO_CONTAINER:-}" ]]; then echo "Error: No such object: x" >&2; exit 1; fi',
      '    case "$*" in',
      '      *Health.Status*)',
      '        n=0; if [[ -f "$STUB_DIR/health-n" ]]; then n="$(cat "$STUB_DIR/health-n")"; fi',
      '        echo $((n + 1)) >"$STUB_DIR/health-n"',
      '        IFS=, read -ra seq <<<"${STUB_HEALTH:-healthy}"',
      '        if ((n >= ${#seq[@]})); then n=$((${#seq[@]} - 1)); fi',
      '        echo "${seq[$n]}" ;;',
      '      *Config.Image*) echo "${STUB_PORTAL_IMAGE:-}" ;;',
      '      *State.Status*) echo "${STUB_STOPPED_STATE-exited 137 false 3}" ;;',
      "    esac",
      "    exit 0 ;;",
      "  exec)",
      '    if [[ "$*" == *PORTAL_PUBLIC_URL* ]]; then printf \'%s\' "${STUB_URL_OUT-portal.example}"; exit "${STUB_URL_EXIT:-0}"; fi',
      '    if [[ "$*" == *cache-control* ]]; then printf \'%s\' "${STUB_LANDING_OUT-ok}"; exit "${STUB_LANDING_EXIT:-0}"; fi',
      '    printf \'%b\' "${STUB_READY_BODY-}"',
      '    exit "${STUB_EXEC_EXIT:-0}" ;;',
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
      '    if [[ -n "${STUB_REQ_WATCH:-}" ]]; then echo "REQ docker $([[ -e "$STUB_REQ_WATCH" ]] && echo present || echo absent) state=$([[ -e "$STUB_STATE_WATCH" ]] && echo present || echo absent)" >>"$STUB_LOG"; fi',
      '    if [[ -n "${STUB_MARKER_SRC:-}" && -f "$STUB_MARKER_SRC" ]]; then cp "$STUB_MARKER_SRC" "$STUB_DIR/marker-seen"; (stat -c %a "$STUB_MARKER_SRC" 2>/dev/null || stat -f %Lp "$STUB_MARKER_SRC") >"$STUB_DIR/marker-mode"; fi',
      '    if [[ -f "$STUB_DIR/envfiles.tmp" ]]; then',
      '      while IFS= read -r l; do echo "ENVFILE $step ${l#ENVFILE@@}" >>"$STUB_LOG"; done <"$STUB_DIR/envfiles.tmp"',
      '      rm -f "$STUB_DIR/envfiles.tmp"',
      "    fi",
      '    if [[ -n "$interactive" ]]; then cat >"$STUB_DIR/stdin-$step"; fi',
      '    name="STUB_EXIT_${step//-/_}"',
      '    if [[ "$step" == record-run ]]; then',
      '      if [[ -f "$STUB_DIR/app/last-daily-ok" ]]; then echo "RECORD stamp=present" >>"$STUB_LOG"; else echo "RECORD stamp=absent" >>"$STUB_LOG"; fi',
      "    fi",
      '    echo "container $step output"',
      '    outname="STUB_OUT_${step//-/_}"',
      '    if [[ -n "${!outname:-}" ]]; then printf \'%b\' "${!outname}"; fi',
      '    exit "${!name:-0}" ;;',
      "esac",
      "exit 0",
    ].join("\n"),
  );
  stub("sleep", 'echo "SLEEP $*" >>"$STUB_LOG"\nexit 0');
  stub(
    "flock",
    'echo "FLOCK $*" >>"$STUB_LOG"\nif [[ -n "${STUB_REQ_WATCH:-}" ]]; then echo "REQ flock $([[ -e "$STUB_REQ_WATCH" ]] && echo present || echo absent) state=$([[ -e "$STUB_STATE_WATCH" ]] && echo present || echo absent)" >>"$STUB_LOG"; fi\nexit "${STUB_FLOCK_EXIT:-0}"',
  );
  stub(
    "timeout",
    'echo "TIMEOUT $*" >>"$STUB_LOG"\nif [[ "$1" == --kill-after=* ]]; then shift 2; else shift 1; fi\nexec "$@"',
  );
  stub("date", 'case "$*" in *%s*) echo "${STUB_EPOCH:-1700000000}" ;; *) echo "${STUB_WEEKDAY:-5}" ;; esac');
  stub("mktemp", 'if [[ -n "${STUB_MKTEMP_FAIL:-}" ]]; then exit 1; fi\nexec /usr/bin/mktemp "$@"');
  stub(
    "find",
    'if [[ -n "${STUB_FIND_FAIL:-}" && "$*" == *-delete* ]]; then exit 1; fi\nif [[ -n "${STUB_FIND_NOT_OWNED:-}" && "$*" == *-user* ]]; then exit 0; fi\nexec /usr/bin/find "$@"',
  );
    stub("tee", 'if [[ -n "${STUB_TEE_FAIL:-}" ]]; then cat >/dev/null; exit 1; fi\nexec /usr/bin/tee "$@"');
  stub(
    "journalctl",
    [
      'echo "JOURNALCTL $*" >>"$STUB_LOG"',
      // the portal counter's read (-t ai-digest-portal): STUB_PORTAL_JOURNAL is the text, STUB_PORTAL_JOURNAL_EXIT a failure
      'if [[ "$*" == *"-t ai-digest-portal"* ]]; then',
      '  if [[ -n "${STUB_PORTAL_JOURNAL_EXIT:-}" ]]; then exit "$STUB_PORTAL_JOURNAL_EXIT"; fi',
      '  printf \'%b\' "${STUB_PORTAL_JOURNAL-}"; exit 0',
      "fi",
      'for i in $(seq 1 ${STUB_JOURNAL_LINES:-3}); do echo "journal line $i"; done',
    ].join("\n"),
  );
  stub(
    "systemctl",
    [
      'echo "SYSTEMCTL $*" >>"$STUB_LOG"',
      // the backup timer is not enabled unless a test says so: a server without the backup units stays as it was
      'case "$1" in',
      '  is-enabled) case "$2" in ai-digest-backup.timer) echo "${STUB_BACKUP_ENABLED-disabled}" ;; ai-digest-portal.service) echo "${STUB_PORTAL_ENABLED-disabled}" ;; ai-digest-manual.path) echo "${STUB_MP_ENABLED-disabled}" ;; ai-digest-tuesday.timer) echo "${STUB_TUESDAY_ENABLED-disabled}" ;; ai-digest-daily.timer) echo "${STUB_DAILY_ENABLED-${STUB_ENABLED:-enabled}}" ;; ai-digest-check.timer) echo "${STUB_CHECK_ENABLED-${STUB_ENABLED:-enabled}}" ;; *) echo "${STUB_ENABLED:-enabled}" ;; esac ;;',
      '  is-active) case "$2" in ai-digest-backup.timer) echo "${STUB_BACKUP_ACTIVE:-active}" ;; ai-digest-portal.service) echo "${STUB_PORTAL_ACTIVE:-active}" ;; ai-digest-tuesday.timer) echo "${STUB_TUESDAY_ACTIVE:-active}" ;; ai-digest-friday.timer) echo "${STUB_FRIDAY_ACTIVE:-${STUB_ACTIVE:-active}}" ;; *) echo "${STUB_ACTIVE:-active}" ;; esac ;;',
      '  start) if [[ -n "${STUB_START_FAIL:-}" ]]; then exit 1; fi ;;',
      '  show)',
      '    if [[ -n "${STUB_SYSTEMCTL_FAIL:-}" ]]; then exit 1; fi',
      '    case "$*" in',
      // the manual path unit: STUB_MP_ACTIVE / STUB_MP_RESULT (set but empty = systemctl printed nothing)
      '      *ai-digest-manual.path*) case "$*" in *ActiveState*) echo "${STUB_MP_ACTIVE-inactive}" ;; *Result*) echo "${STUB_MP_RESULT-success}" ;; esac ;;',
      // systemd 255 (the server, 2026-11-17) ignores --timestamp=unix for show -P: it prints a calendar date
      '      *NextElapseUSecRealtime*) echo "Wed 2026-11-18 04:00:00 UTC" ;;',
      '      *ActiveState*ai-digest-tuesday.service*) echo "${STUB_TUESDAY_SHOW_ACTIVE-${STUB_SHOW_ACTIVE-failed}}" ;;',
      '      *ActiveState*ai-digest-newsletter.service*) echo "${STUB_NEWSLETTER_SHOW_ACTIVE-${STUB_SHOW_ACTIVE-failed}}" ;;',
      '      *ActiveState*) echo "${STUB_SHOW_ACTIVE-failed}" ;;',
      '      *Result*) echo "${STUB_SHOW_RESULT-exit-code}" ;;',
      '      *NRestarts*) echo "${STUB_SHOW_NRESTARTS-2}" ;;',
      '    esac ;;',
      // the manual window check: STUB_NEXT_<daily|friday|check|backup> is the timer's next elapse as @<epoch>
      // (empty = no next elapse); list-timers answers JSON in microseconds like systemd 255
      '  list-timers)',
      '    if [[ -n "${STUB_SYSTEMCTL_FAIL:-}" ]]; then exit 1; fi',
      '    for a in "$@"; do case "$a" in ai-digest-*.timer) t="${a#ai-digest-}"; t="${t%.timer}"; v="STUB_NEXT_$t"; n="${!v-}";',
      '      if [[ -z "$n" ]]; then echo "[{\\"next\\":null,\\"left\\":null,\\"unit\\":\\"$a\\"}]";',
      '      elif [[ "$n" == @* ]]; then echo "[{\\"next\\":${n#@}000000,\\"left\\":1,\\"unit\\":\\"$a\\"}]";',
      '      else echo "[{\\"next\\":\\"$n\\",\\"unit\\":\\"$a\\"}]"; fi ;; esac; done ;;',
      "esac",
      "exit 0",
    ].join("\n"),
  );
});
beforeEach(() => {
  rmSync(appDir, { recursive: true, force: true });
  rmSync(join(dir, "pull"), { recursive: true, force: true });
  mkdirSync(join(appDir, "root", "data"), { recursive: true });
  writeFileSync(join(appDir, "deploy.env"), `APP_TAG=${SHA}\n`);
  // a valid history that names this image: deploy=unknown is an alarm now (deploy-unknown), so the default is `current`
  writeFileSync(join(appDir, "deploy-history"), `1 ${SHA}\n`);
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
  rmSync(join(dir, "health-n"), { force: true });
  const r = spawnSync("/bin/bash", [WRAPPER, ...args], {
    encoding: "utf8",
    timeout: 30000,
    env: {
      PATH: process.env.PATH,
      AI_DIGEST_RUN_DRY_RUN: "1",
      AI_DIGEST_RUN_APP_DIR: appDir,
      AI_DIGEST_RUN_TEST_PATH: stubBin,
      AI_DIGEST_RUN_PULL_STAMP: join(dir, "pull", "last-pull"),
      AI_DIGEST_RUN_CADDY_SITE: join(dir, "caddy", "site.caddy"),
      AI_DIGEST_RUN_CADDY_DROPIN: join(dir, "caddy", "dropin.conf"),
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
    // the run-record container is not an engine step: tests of the scheduled steps never see it here
    steps: lines.filter((l) => l.startsWith("STEP ") && l !== "STEP record-run").map((l) => l.slice(5)),
    record: lines.find((l) => l.startsWith("DOCKER run ") && l.includes(" --name ai-digest-run-record-")),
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
    expect(r.steps).toEqual(["check-mail", "fetch", "transcripts", "summarise", "newsletter", "demo"]);
    const timeouts: Record<string, string> = { "check-mail": "120", fetch: "900", transcripts: "3600", summarise: "3600", newsletter: "120", demo: "120" };
    for (const step of r.steps) {
      const line = runFor(r, step);
      // the stub names a step by the engine command; the wrapper's step (container) name is `newsletter-prune` for `newsletter prune`
      const name = step === "newsletter" ? "newsletter-prune" : step === "demo" ? "demo-prune" : step;
      for (const flag of [
        `--rm --name ai-digest-run-${name} --pull never --read-only`,
        "--tmpfs /tmp:rw,exec,nosuid,nodev,size=256m",
        "--tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000",
        "--cap-drop ALL --security-opt no-new-privileges --memory 2g --pids-limit 512",
        "-e CLAUDE_CONFIG_DIR=/home/node/.claude",
        "-e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1",
        `-v ${appDir}/root:/srv/ai-digest`,
        `${IMAGE}:${SHA} ${step === "newsletter" ? "newsletter prune" : step === "demo" ? "demo prune" : step}`,
      ]) {
        expect(line, `${step}: ${flag}`).toContain(flag);
      }
      expect(r.log).toContain(`TIMEOUT --kill-after=30 ${timeouts[step]} docker run`);
    }
    expect(r.log).toContain("FLOCK -w 1800");
  });

  it("every step runs whatever an earlier step exited; the final exit is the worst", () => {
    const a = wrap(["daily"], { STUB_EXIT_fetch: "1" });
    expect(a.steps).toEqual(["check-mail", "fetch", "transcripts", "summarise", "newsletter", "demo"]);
    expect(a.code).toBe(1);
    const b = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_EXIT_summarise: "2" });
    expect(b.steps).toEqual(["check-mail", "fetch", "transcripts", "summarise", "newsletter", "demo"]);
    expect(b.code).toBe(2);
  });

  it("a timed-out step's container is removed before the next step starts", () => {
    for (const code of ["124", "137"]) {
      const r = wrap(["daily"], { STUB_EXIT_transcripts: code });
      expect(r.steps).toEqual(["check-mail", "fetch", "transcripts", "summarise", "newsletter", "demo"]);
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
    expect(bad.steps).toEqual(["check-mail", "fetch", "summarise", "newsletter", "demo"]);
    expect(bad.code).toBe(3);
    expect(bad.out + bad.err).toMatch(/step=transcripts skipped.*transcript-proxy/);
    expect(bad.log + bad.out + bad.err).not.toContain("8.8.8.8");
  });

  it("secrets.env goes only to check-mail, fetch, summarise, send and notify-failure", () => {
    const d = wrap(["daily"]);
    expect(d.envfiles.filter((e) => e.endsWith("secrets.env")).map((e) => e.split(" ")[0])).toEqual([
      "check-mail",
      "fetch",
      "summarise",
    ]);
    expect(runFor(d, "check-mail")).not.toContain(".run-env.");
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
    expect(lines.filter((l) => /^run: mode=daily step=[\w-]+ exit=\d+ seconds=\d+$/.test(l)).map((l) => l.split(" ")[2])).toEqual([
      "step=check-mail",
      "step=fetch",
      "step=transcripts",
      "step=summarise",
      "step=newsletter-prune",
      "step=demo-prune",
    ]);
    // seconds is wall-clock time; a loaded machine can round a stub step up to 1 s
    expect(lines.some((l) => /^run: mode=daily step=fetch exit=1 seconds=\d+$/.test(l))).toBe(true);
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

describe("ai-digest-run newsletter (the list unit's run) and the Friday/Tuesday trigger", () => {
  const COUNTS = "newsletter: send edition=2026-W49-5 subscribers=3 sent=2 rejected=0 uncertain=0 held=0 gone=1 left=0";
  const portalEnv = () => writeFileSync(join(appDir, "portal.env"), "SMTP_HOST=smtp.example.com\n");
  const START = "SYSTEMCTL start --no-block ai-digest-newsletter.service";

  it("no portal.env: skipped, exit 0, no container", () => {
    const r = wrap(["newsletter"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("run: mode=newsletter skipped reason=no_portal_env");
    expect(r.steps).toEqual([]);
  });

  it("with portal.env: one container with the portal env file and never secrets.env, lock 600, 1200 s, no run record", () => {
    portalEnv();
    const r = wrap(["newsletter"], { STUB_OUT_newsletter: "newsletter: send skipped reason=no_subscribers\n" });
    expect(r.code).toBe(0);
    expect(r.steps).toEqual(["newsletter"]);
    expect(r.runs.find((l) => l.includes("--name ai-digest-run-newsletter-send "))).toMatch(new RegExp(`${IMAGE}:${SHA} newsletter send$`));
    expect(r.envfiles).toEqual(["newsletter portal.env"]);
    expect(r.log).not.toContain("secrets.env");
    expect(r.log).toContain("FLOCK -w 600");
    expect(r.log).toContain("TIMEOUT --kill-after=30 1200 docker run");
    expect(r.record).toBeUndefined();
    expect(r.out).toContain("run: mode=newsletter exit=0");
  });

  it("the old usage text of an image before `newsletter send`: skipped image_predates, exit 0 even when the step exits 2", () => {
    portalEnv();
    const r = wrap(["newsletter"], { STUB_OUT_newsletter: `${NEWSLETTER_USAGE_PREDATES}\n`, STUB_EXIT_newsletter: "2" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("run: mode=newsletter skipped reason=image_predates");
  });

  it("a step exit 1 is exit 1; the counts line becomes one line of integers and fixed words, nothing else is copied", () => {
    portalEnv();
    const r = wrap(["newsletter"], {
      STUB_OUT_newsletter: `secret-looking noise a@b.example\n${COUNTS}\n`,
      STUB_EXIT_newsletter: "1",
    });
    expect(r.code).toBe(1);
    expect(r.out).toContain("run: mode=newsletter step=newsletter-send exit=1");
    expect(r.out).toContain("run: mode=newsletter edition=2026-W49-5 sent=2 rejected=0 uncertain=0 left=0\n");
    const mine = r.out.split("\n").filter((l) => l.startsWith("run: mode=newsletter edition="));
    expect(mine).toHaveLength(1);
    const stopped = wrap(["newsletter"], { STUB_OUT_newsletter: `${COUNTS} stopped=conn smtp=421\n`, STUB_EXIT_newsletter: "1" });
    expect(stopped.out).toContain("run: mode=newsletter edition=2026-W49-5 sent=2 rejected=0 uncertain=0 left=0 stopped=conn\n");
  });

  it("a skipped line reaches the run line (OB-423); exit stays 0", () => {
    portalEnv();
    const r = wrap(["newsletter"], { STUB_OUT_newsletter: "newsletter: send skipped reason=no_subscribers\n" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("run: mode=newsletter skipped reason=no_subscribers\n");
    expect(r.out).not.toContain("result=none");
  });

  it("a refused line reaches the run line as its reason word only, exit 2", () => {
    portalEnv();
    const r = wrap(["newsletter"], {
      STUB_OUT_newsletter: "newsletter: send refused reason=config missing=PORTAL_PUBLIC_URL\n",
      STUB_EXIT_newsletter: "2",
    });
    expect(r.code).toBe(2);
    expect(r.out).toContain("run: mode=newsletter refused reason=config\n");
    expect(r.out.split("\n").filter((l) => l.startsWith("run: mode=newsletter refused"))).toEqual(["run: mode=newsletter refused reason=config"]);
  });

  it("a counts line prints the counts run line and no outcome line", () => {
    portalEnv();
    const r = wrap(["newsletter"], { STUB_OUT_newsletter: `${COUNTS}\n` });
    expect(r.out).toContain("run: mode=newsletter edition=2026-W49-5 sent=2");
    expect(r.out).not.toMatch(/run: mode=newsletter (skipped|refused) /);
  });

  it("exit 0 with no result line at all is result=none, exit 1 (OB-419); exit 1 with no line is exit 1 without it", () => {
    portalEnv();
    const a = wrap(["newsletter"], { STUB_OUT_newsletter: "noise\n" });
    expect(a.out).toContain("run: mode=newsletter result=none\n");
    expect(a.code).toBe(1);
    const b = wrap(["newsletter"], { STUB_OUT_newsletter: "noise\n", STUB_EXIT_newsletter: "1" });
    expect(b.code).toBe(1);
    expect(b.out).not.toContain("result=none");
  });

  it("detail line: held started rows and dead addresses join the counts run line, which stays unchanged; exit unchanged (audit-batch-2026-12 p3)", () => {
    portalEnv();
    const r = wrap(["newsletter"], {
      STUB_OUT_newsletter: `newsletter: send held edition=2026-W49-5 sent=1 rejected=0 started=2\nnewsletter: send dead=1 editions=3\n${COUNTS}\n`,
    });
    expect(r.code).toBe(0);
    expect(r.out).toContain("run: mode=newsletter edition=2026-W49-5 sent=2 rejected=0 uncertain=0 left=0\n");
    expect(r.out).toContain("run: mode=newsletter detail started=2 dead=1\n");
    expect(r.out.split("\n").filter((l) => l.startsWith("run: mode=newsletter detail"))).toHaveLength(1);
  });

  it("detail line: a store line with exit 2 names the store and its state, nothing of the tail", () => {
    portalEnv();
    const r = wrap(["newsletter"], {
      STUB_OUT_newsletter: "newsletter: send store=busy db=editions | SQLITE_BUSY\n",
      STUB_EXIT_newsletter: "2",
    });
    expect(r.code).toBe(2);
    expect(r.out).toContain("run: mode=newsletter detail store=busy db=editions\n");
    expect(r.out.split("\n").find((l) => l.startsWith("run: mode=newsletter detail"))).not.toContain("SQLITE_BUSY");
  });

  it("detail line: held started=0 with no dead and no store prints no detail line", () => {
    portalEnv();
    const r = wrap(["newsletter"], { STUB_OUT_newsletter: `newsletter: send held edition=2026-W49-5 sent=1 rejected=1 started=0\n${COUNTS}\n` });
    expect(r.out).not.toContain("mode=newsletter detail");
    expect(r.code).toBe(0);
  });

  it("the wrapper's copies of the held, dead and store patterns equal the fixtures; the counts line matches none", () => {
    const sh = readFileSync(WRAPPER, "utf8");
    const shq = (re: string) => re.replace(/\\\\/g, "\\");
    for (const [name, re] of [["NEWSLETTER_HELD_ERE", NEWSLETTER_HELD_ERE], ["NEWSLETTER_DEAD_ERE", NEWSLETTER_DEAD_ERE], ["NEWSLETTER_STORE_ERE", NEWSLETTER_STORE_ERE]] as const) {
      expect(sh).toContain(`${name}='${shq(re)}'`);
      expect(new RegExp(re).test(COUNTS)).toBe(false);
    }
    expect(new RegExp(NEWSLETTER_HELD_ERE).test("newsletter: send held edition=2026-W49-5 sent=1 rejected=1 started=1")).toBe(true);
    expect(new RegExp(NEWSLETTER_DEAD_ERE).test("newsletter: send dead=2 editions=3")).toBe(true);
    expect(new RegExp(NEWSLETTER_STORE_ERE).test("newsletter: send store=unavailable db=sends | SqliteError SQLITE_NOTADB")).toBe(true);
    expect(new RegExp(NEWSLETTER_SEND_ERE).test(COUNTS)).toBe(true);
  });

  it("the wrapper's copy of the outcome pattern equals the fixture; the real engine lines match it, counts do not", () => {
    const sh = readFileSync(WRAPPER, "utf8");
    expect(sh).toContain(`NEWSLETTER_OUTCOME_ERE='${NEWSLETTER_OUTCOME_ERE}'`);
    const re = new RegExp(NEWSLETTER_OUTCOME_ERE);
    for (const l of [
      "newsletter: send skipped reason=no_edition",
      "newsletter: send skipped reason=stale edition=2026-W49-5",
      "newsletter: send skipped reason=no_store",
      "newsletter: send skipped reason=no_subscribers",
      "newsletter: send refused reason=config missing=SMTP_HOST,MAIL_FROM",
      "newsletter: send refused reason=compose edition=2026-W49-5",
      "newsletter: send refused reason=no_file edition=2026-W49-5",
    ])
      expect(re.test(l), l).toBe(true);
    expect(re.test(COUNTS)).toBe(false);
    expect(re.test("newsletter: send held edition=2026-W49-5 pending=1")).toBe(false);
  });

  it("the wrapper's copies of the usage text and the counts pattern equal the fixtures", () => {
    const sh = readFileSync(WRAPPER, "utf8");
    expect(sh).toContain(`NEWSLETTER_USAGE_PREDATES='${NEWSLETTER_USAGE_PREDATES}'`);
    expect(sh).toContain(`NEWSLETTER_SEND_ERE='${NEWSLETTER_SEND_ERE}'`);
    expect(new RegExp(NEWSLETTER_SEND_ERE).test(COUNTS)).toBe(true);
  });

  it("an extra argument is usage, exit 2", () => {
    expect(wrap(["newsletter", "x"]).code).toBe(2);
  });

  it.each(["friday", "tuesday"])("%s: the list start precedes the alert line; a failed start is the reason newsletter-start (OB-419)", (mode) => {
    const day = mode === "friday" ? "5" : "2";
    const r = wrap([mode], { STUB_WEEKDAY: day });
    expect(r.code).toBe(0);
    expect(r.log).toContain(START);
    expect(r.out).toContain(`run: mode=${mode} newsletter=started`);
    expect(r.out.indexOf(`run: mode=${mode} newsletter=started`)).toBeLessThan(r.out.indexOf(`run: mode=${mode} alert=no`));
    expect(r.out).toContain(`run: mode=${mode} exit=0`);
    const f = wrap([mode], { STUB_WEEKDAY: day, STUB_START_FAIL: "1" });
    expect(f.code).toBe(1);
    expect(f.out).toContain(`run: mode=${mode} newsletter=start_failed`);
    expect(f.out.indexOf(`run: mode=${mode} newsletter=start_failed`)).toBeLessThan(
      f.out.indexOf(`run: mode=${mode} alert=yes reasons=newsletter-start`),
    );
    expect(f.out).toContain(`run: mode=${mode} exit=1`);
    expect(f.record).toContain("--reasons newsletter-start");
  });

  it("friday: a send that failed (exit 2) still starts the list unit; a build exit 2 skips send and the start", () => {
    const a = wrap(["friday"], { STUB_EXIT_send: "2" });
    expect(a.log).toContain(START);
    const b = wrap(["friday"], { STUB_EXIT_build_digest: "2" });
    expect(b.steps).toEqual(["build-digest"]);
    expect(b.log).not.toContain(START);
    expect(b.out).not.toContain(" newsletter=");
    expect(b.out).not.toContain("newsletter-start");
  });

  it("the check and the daily run never start the list unit", () => {
    expect(wrap(["daily"]).log).not.toContain("ai-digest-newsletter.service");
  });

  it("alert ai-digest-newsletter.service runs notify-failure, not unknown unit", () => {
    const r = wrap(["alert", "ai-digest-newsletter.service"], { MONITOR_INVOCATION_ID: INVOCATION, MONITOR_EXIT_STATUS: "1" });
    expect(r.code).toBe(0);
    expect(r.err).not.toContain("unknown unit");
    expect(runFor(r, "notify-failure")).toContain("notify-failure --unit ai-digest-newsletter.service --status 1");
  });

  it("the run-active marker of a list run says mode=newsletter", () => {
    portalEnv();
    const r = wrap(["newsletter"], {
      STUB_MARKER_SRC: join(appDir, "root", "data", "run-active"),
      STUB_OUT_newsletter: "newsletter: send skipped reason=no_subscribers\n",
    });
    expect(r.code).toBe(0);
    expect(readFileSync(join(dir, "marker-seen"), "utf8")).toBe("mode=newsletter started=1700000000\n");
  });
});

describe("ai-digest-run check", () => {
  const NOW = 1700000000;
  const HOUR = 3600;
  function writeStamp(ageHours: number | null, content?: string) {
    const f = join(appDir, "last-daily-ok");
    writeFileSync(f, content ?? `${NOW - (ageHours as number) * HOUR}\n`);
    chmodSync(f, 0o600);
  }
  const base = { STUB_EPOCH: String(NOW) };

  it("prints the two timer lines, runs check-sent without a secrets env-file, exit = its exit", () => {
    writeStamp(1);
    const r = wrap(["check"], { ...base, STUB_EXIT_check_sent: "1", STUB_ENABLED: "disabled", STUB_ACTIVE: "inactive" });
    expect(r.steps).toEqual(["newsletter", "check-sent"]);
    expect(r.code).toBe(1);
    expect(r.out).toContain("run: mode=check timer=ai-digest-daily.timer enabled=disabled active=inactive");
    expect(r.out).toContain("run: mode=check timer=ai-digest-friday.timer enabled=disabled active=inactive");
    expect(r.envfiles).toEqual([]);
    expect(wrap(["check"], base).code).toBe(0);
  });

  it("Friday, stamp 27 h old, timers enabled and active, check-sent ok: exit 0 and the daily_ok line", () => {
    writeStamp(27);
    const r = wrap(["check"], base);
    expect(r.code).toBe(0);
    expect(r.out).toContain("run: mode=check daily_ok=27h\n");
    expect(r.out).not.toContain("stale");
    expect(r.steps).toEqual(["newsletter", "check-sent"]);
  });

  it("stamp 49 h old is stale: line says stale, exit 1, check-sent still runs", () => {
    writeStamp(49);
    const r = wrap(["check"], base);
    expect(r.code).toBe(1);
    expect(r.out).toContain("run: mode=check daily_ok=49h stale\n");
    expect(r.steps).toEqual(["newsletter", "check-sent"]);
  });

  it("stamp exactly 48 h old is not yet stale", () => {
    writeStamp(48);
    const r = wrap(["check"], base);
    expect(r.code).toBe(0);
    expect(r.out).toContain("run: mode=check daily_ok=48h\n");
  });

  it("missing stamp: daily_ok=missing, exit 1", () => {
    const r = wrap(["check"], base);
    expect(r.code).toBe(1);
    expect(r.out).toContain("run: mode=check daily_ok=missing\n");
  });

  it("symlink, foreign owner, junk and multi-line stamps are invalid, exit 1", () => {
    writeFileSync(join(dir, "elsewhere"), `${NOW}\n`);
    symlinkSync(join(dir, "elsewhere"), join(appDir, "last-daily-ok"));
    const a = wrap(["check"], base);
    expect([a.code, a.out.includes("daily_ok=invalid\n")]).toEqual([1, true]);
    rmSync(join(appDir, "last-daily-ok"));
    writeStamp(1);
    const b = wrap(["check"], { ...base, STUB_FIND_NOT_OWNED: "1" });
    expect([b.code, b.out.includes("daily_ok=invalid\n")]).toEqual([1, true]);
    for (const junk of ["abc\n", `${NOW}\n${NOW}\n`, `${NOW + 100000}\n`, "\n"]) {
      writeStamp(null, junk);
      const c = wrap(["check"], base);
      expect([junk, c.code, c.out.includes("daily_ok=invalid\n")]).toEqual([junk, 1, true]);
    }
  });

  it.each([
    ["disabled", "active"],
    ["enabled", "inactive"],
  ])("a timer %s/%s is a liveness failure: exit 1, the timer line is unchanged", (en, ac) => {
    writeStamp(1);
    const r = wrap(["check"], { ...base, STUB_ENABLED: en, STUB_ACTIVE: ac });
    expect(r.code).toBe(1);
    expect(r.out).toContain(`run: mode=check timer=ai-digest-daily.timer enabled=${en} active=${ac}\n`);
  });

  it("takes the run lock with a 300 s wait; busy lock exits 3 and runs no step", () => {
    writeStamp(1);
    const r = wrap(["check"], base);
    expect(r.log).toMatch(/FLOCK -w 300 9/);
    const busy = wrap(["check"], { ...base, STUB_FLOCK_EXIT: "1" });
    expect(busy.code).toBe(3);
    expect(busy.out).toContain("lock busy");
    expect(busy.steps).toEqual([]);
  });

  it("Monday to Thursday: check-sent --previous exit 0 is `previous=sent`, exit 0", () => {
    writeStamp(1);
    const r = wrap(["check"], { ...base, STUB_WEEKDAY: "1" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("run: mode=check previous=sent\n");
    expect(r.out).not.toContain("late:");
    expect(r.out).not.toContain("missed");
    expect(r.runs.some((l) => l.includes("ai-digest-run-check-sent-previous") && / check-sent --previous$/.test(l))).toBe(true);
    expect(r.runs.some((l) => l.includes("--env-file"))).toBe(false);
  });

  it("Monday to Thursday: check-sent --previous exit 1 prints `missed` and exits 1", () => {
    writeStamp(1);
    const r = wrap(["check"], { ...base, STUB_WEEKDAY: "3", STUB_EXIT_check_sent: "1" });
    expect(r.code).toBe(1);
    expect(r.out).toContain("run: mode=check missed: started on weekday 3");
    expect(r.out).not.toContain("late:");
  });

  it("Friday to Sunday never uses --previous", () => {
    writeStamp(1);
    for (const wd of ["5", "6", "7"]) {
      const r = wrap(["check"], { ...base, STUB_WEEKDAY: wd });
      expect(r.runs.some((l) => l.includes("--previous")), wd).toBe(false);
    }
  });

  it("a check-sent step error (exit 2) wins over liveness: exit 2", () => {
    const r = wrap(["check"], { ...base, STUB_EXIT_check_sent: "2" });
    expect(r.code).toBe(2);
  });
});

describe("ai-digest-run check: backup and pull freshness (gated on the backup timer)", () => {
  const NOW = 1700000000;
  const HOUR = 3600;
  const base = { STUB_EPOCH: String(NOW) };
  const on = { ...base, STUB_BACKUP_ENABLED: "enabled" };
  function stamp(path: string, ageHours: number | null, content?: string) {
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, content ?? `${NOW - (ageHours as number) * HOUR}\n`);
    chmodSync(path, 0o600);
  }
  const daily = () => stamp(join(appDir, "last-daily-ok"), 1);
  const backup = (age: number | null, content?: string) => stamp(join(appDir, "last-backup-ok"), age, content);
  const pull = (age: number | null, content?: string) => stamp(join(dir, "pull", "last-pull"), age, content);

  it("timer not enabled: one `backup=not-enabled` line, no backup lines, exit as today even with no stamps", () => {
    daily();
    const r = wrap(["check"], base);
    expect(r.code).toBe(0);
    expect(r.out).toContain("run: mode=check backup=not-enabled\n");
    expect(r.out).not.toContain("backup_ok");
    expect(r.out).not.toContain("pull_ok");
    expect(r.out).not.toContain("timer=ai-digest-backup.timer");
    expect(r.log).toContain("SYSTEMCTL is-enabled ai-digest-backup.timer");
    expect(r.steps).toEqual(["newsletter", "check-sent"]);
  });

  it("timer enabled, both stamps fresh: its timer line, backup_ok and pull_ok lines, exit 0", () => {
    daily();
    backup(1);
    pull(2);
    const r = wrap(["check"], on);
    expect(r.code).toBe(0);
    expect(r.out).toContain("run: mode=check timer=ai-digest-backup.timer enabled=enabled active=active\n");
    expect(r.out).toContain("run: mode=check backup_ok=1h\n");
    expect(r.out).toContain("run: mode=check pull_ok=2h\n");
    expect(r.out).not.toContain("backup=not-enabled");
  });

  it.each([
    ["backup", 48, 49],
    ["pull", 72, 73],
  ])("%s stamp: exactly %i h is fresh, %i h is stale and exits 1", (which, fresh, stale) => {
    daily();
    const setup = (age: number) => (which === "backup" ? (backup(age), pull(1)) : (backup(1), pull(age)));
    setup(fresh);
    const a = wrap(["check"], on);
    expect(a.code).toBe(0);
    expect(a.out).toContain(`run: mode=check ${which}_ok=${fresh}h\n`);
    setup(stale);
    const b = wrap(["check"], on);
    expect(b.code).toBe(1);
    expect(b.out).toContain(`run: mode=check ${which}_ok=${stale}h stale\n`);
    expect(b.steps).toEqual(["newsletter", "check-sent"]);
  });

  it("a missing stamp is `missing`, exit 1 (each of the two)", () => {
    daily();
    backup(1);
    const a = wrap(["check"], on);
    expect([a.code, a.out.includes("run: mode=check pull_ok=missing\n")]).toEqual([1, true]);
    rmSync(join(appDir, "last-backup-ok"));
    pull(1);
    const b = wrap(["check"], on);
    expect([b.code, b.out.includes("run: mode=check backup_ok=missing\n")]).toEqual([1, true]);
  });

  it("a symlink, junk, a multi-line, a future-dated or a foreign-owner stamp is `invalid`, exit 1", () => {
    daily();
    pull(1);
    writeFileSync(join(dir, "elsewhere"), `${NOW}\n`);
    symlinkSync(join(dir, "elsewhere"), join(appDir, "last-backup-ok"));
    const a = wrap(["check"], on);
    expect([a.code, a.out.includes("run: mode=check backup_ok=invalid\n")]).toEqual([1, true]);
    rmSync(join(appDir, "last-backup-ok"));
    for (const junk of ["abc\n", `${NOW}\n${NOW}\n`, `${NOW + 100000}\n`, "\n"]) {
      backup(null, junk);
      const c = wrap(["check"], on);
      expect([junk, c.code, c.out.includes("run: mode=check backup_ok=invalid\n")]).toEqual([junk, 1, true]);
    }
    backup(1);
    const d = wrap(["check"], { ...on, STUB_FIND_NOT_OWNED: "1" });
    expect(d.code).toBe(1);
    expect(d.out).toContain("run: mode=check backup_ok=invalid\n");
    expect(d.out).toContain("run: mode=check pull_ok=invalid\n");
  });

  it("an enabled but inactive backup timer is a liveness failure: exit 1, the timer line says so", () => {
    daily();
    backup(1);
    pull(1);
    const r = wrap(["check"], { ...on, STUB_BACKUP_ACTIVE: "inactive" });
    expect(r.code).toBe(1);
    expect(r.out).toContain("run: mode=check timer=ai-digest-backup.timer enabled=enabled active=inactive\n");
  });
});

describe("ai-digest-run check: portal (gated on the portal unit being enabled)", () => {
  const NOW = 1700000000;
  const base = { STUB_EPOCH: String(NOW) };
  const CUR = `${IMAGE}:${SHA}`;
  const READY_YES = "ready=yes\\nconfig=ok\\ndb=ok version=1/1\\nsmtp=ok\\n";
  const on = { ...base, STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_IMAGE: CUR, STUB_READY_BODY: READY_YES };
  const daily = () => {
    const f = join(appDir, "last-daily-ok");
    writeFileSync(f, `${NOW - 3600}\n`);
    chmodSync(f, 0o600);
  };
  const line = (a: string, h: string, i: string) => `run: mode=check portal=enabled active=${a} health=${h} image=${i}`;

  it("not enabled or not found: `portal=not-enabled`, no container is inspected, exit as today", () => {
    daily();
    for (const en of ["disabled", "not-found"]) {
      const r = wrap(["check"], { ...base, STUB_PORTAL_ENABLED: en });
      expect([en, r.code]).toEqual([en, 0]);
      expect(r.out).toContain("run: mode=check portal=not-enabled\n");
      expect(r.log).not.toContain("DOCKER inspect");
      expect(r.log).not.toContain("DOCKER exec");
    }
  });

  it("ready: one `docker exec` of the readiness route with ?smtp=1 under a 50 s timeout, `ready=yes problems=none`, exit 0", () => {
    daily();
    const r = wrap(["check"], on);
    expect(r.code).toBe(0);
    expect(r.out).toContain(`${line("active", "healthy", "current")} ready=yes problems=none\n`);
    expect(r.log).toContain("TIMEOUT 50 docker exec ai-digest-portal node -e");
    expect(r.log).toContain("http://127.0.0.1:3000/api/health/ready?smtp=1");
    expect(r.log).toContain("AbortSignal.timeout(45000)");
    expect(r.log.match(/DOCKER exec .*ready/g)).toHaveLength(1);
  });

  it("ready=no: names only, exit 1 (config names, db code and smtp code are assembled)", () => {
    daily();
    const a = wrap(["check"], { ...on, STUB_READY_BODY: "ready=no\\nconfig=invalid problems=SMTP_PASS\\ndb=ok version=1/1\\nsmtp=skipped\\n" });
    expect(a.code).toBe(1);
    expect(a.out).toContain("ready=no problems=SMTP_PASS\n");
    const b = wrap(["check"], {
      ...on,
      STUB_READY_BODY: "ready=no\\nconfig=invalid problems=PORTAL_LOGIN_EMAIL,SMTP_PASS\\ndb=DB_TOO_NEW\\nsmtp=failed code=EAUTH response=535 nope\\n",
    });
    expect(b.out).toContain("ready=no problems=PORTAL_LOGIN_EMAIL,SMTP_PASS,db=DB_TOO_NEW,smtp=EAUTH\n");
  });

  it("a body with a planted secret-like value and junk: only filtered names reach the output", () => {
    daily();
    const r = wrap(["check"], {
      ...on,
      STUB_READY_BODY: "ready=no\\nconfig=invalid problems=SMTP_PASS,hunter2-secret value,PW=abc\\ndb=ok\\nsmtp=failed code=bad value response=hunter2-secret\\n",
    });
    expect(r.code).toBe(1);
    expect(r.out).not.toContain("hunter2");
    expect(r.out).not.toContain("value");
    expect(r.out).toContain("ready=no problems=SMTP_PASS");
  });

  it.each(READINESS_FIXTURES.map((f) => [f.name, f] as const))("shared fixture: %s (same ready/problems as ad-ops-root)", (_n, f) => {
    daily();
    const r = wrap(["check"], { ...on, STUB_READY_BODY: f.lines.join("\\n") });
    expect(r.out).toContain(`${line("active", "healthy", "current")} ready=${f.ready} problems=${f.problems}\n`);
    // The chat words of the shared expectation (the mode is ad-ops only); the words line is printed when ready is known.
    if (f.ready !== "unknown") {
      const c = f.chat ?? NO_CHAT;
      expect(r.out).toContain(`chat_db=${c.chatDb} share_db=${c.shareDb} chat_reason=${c.reason} chat_bin=${c.bin} settings_db=${(f.stores ?? NO_STORES).settingsDb} usage_db=${(f.stores ?? NO_STORES).usageDb}\n`);
    }
    if (f.ready !== "unknown") {
      const m = f.m3 ?? NO_M3;
      expect(r.out).toContain(`run: mode=check plan_db=${m.planDb} guests_db=${m.guestsDb} newsletter_db=${m.newsletterDb} editions_db=${m.editionsDb}\n`);
      expect(r.out).toContain(`run: mode=check demo_db=${f.demo ?? NO_DEMO}\n`);
    } else {
      expect(r.out).not.toContain("run: mode=check demo_db=");
    }
    // Only `ready=yes` keeps the check green (`unsupported` is an alarm since OB-85); a coded `engine_db=`/`runs_db=`
    // line other than `ok` is its own alarm (OB-83), however the ready word reads.
    const engineAlarm = f.lines.some((l) => /^(engine_db|runs_db)=(?!ok\b)\S/.test(l));
    const chatAlarm = (f.checkReasons ?? []).length > 0;
    expect(r.code).toBe(f.ready === "yes" && !engineAlarm && !chatAlarm ? 0 : 1);
    // The chat words are informational: they never reach ready/problems, only the check's own reasons.
    const reasonList = /--reasons (\S+)/.exec(r.record ?? "")?.[1].split(",") ?? [];
    expect(reasonList.filter((x) => /^(chat|share|settings|usage|plan|guests|newsletter|editions|demo)-(db|config)$/.test(x))).toEqual(f.checkReasons ?? []);
  });

  it("an exec that fails or answers nothing: `ready=unknown`, exit 1", () => {
    daily();
    const a = wrap(["check"], { ...on, STUB_EXEC_EXIT: "124", STUB_READY_BODY: "" });
    expect(a.code).toBe(1);
    expect(a.out).toContain("ready=unknown problems=unknown\n");
    const b = wrap(["check"], { ...on, STUB_READY_BODY: "<html>no</html>\\n" });
    expect([b.code, b.out]).toEqual([1, expect.stringContaining("ready=unknown")]);
  });

  it("not healthy: no readiness exec, `ready=unknown`", () => {
    daily();
    const r = wrap(["check"], { ...on, STUB_HEALTH: "unhealthy" });
    expect(r.log).not.toContain("DOCKER exec");
    expect(r.out).toContain("ready=unknown");
  });

  it("enabled, active, healthy, on the deployed image: one line, exit 0", () => {
    daily();
    const r = wrap(["check"], on);
    expect(r.code).toBe(0);
    expect(r.out).toContain(line("active", "healthy", "current"));
    expect(r.log).not.toContain("SLEEP");
  });

  it.each([
    ["inactive", { STUB_PORTAL_ACTIVE: "inactive" }, line("inactive", "healthy", "current")],
    ["failed", { STUB_PORTAL_ACTIVE: "failed" }, line("failed", "healthy", "current")],
    ["unhealthy", { STUB_HEALTH: "unhealthy" }, line("active", "unhealthy", "current")],
    ["no container", { STUB_NO_CONTAINER: "1" }, line("active", "none", "none")],
    ["other image", { STUB_PORTAL_IMAGE: `${IMAGE}:${OTHER_SHA}` }, line("active", "healthy", "other")],
  ])("%s: exit 1 and the line names it", (_n, env, expected) => {
    daily();
    const r = wrap(["check"], { ...on, ...env });
    expect(r.out).toContain(expected);
    expect(r.code).toBe(1);
  });

  it("`starting` then `healthy`: re-read after a sleep, exit 0 and the final line", () => {
    daily();
    const r = wrap(["check"], { ...on, STUB_HEALTH: "starting,starting,healthy" });
    expect(r.code).toBe(0);
    expect(r.out).toContain(line("active", "healthy", "current"));
    expect(r.log.match(/^SLEEP 5$/gm)).toHaveLength(2);
  });

  it("`starting` throughout: 12 re-reads, then exit 1", () => {
    daily();
    const r = wrap(["check"], { ...on, STUB_HEALTH: "starting" });
    expect(r.code).toBe(1);
    expect(r.out).toContain(line("active", "starting", "current"));
    expect(r.log.match(/^SLEEP 5$/gm)).toHaveLength(12);
  });

  it("`starting` then `unhealthy`: exit 1 on the unhealthy line", () => {
    daily();
    const r = wrap(["check"], { ...on, STUB_HEALTH: "starting,unhealthy" });
    expect(r.code).toBe(1);
    expect(r.out).toContain(line("active", "unhealthy", "current"));
  });
});

describe("ai-digest-run check: landing (OB-266)", () => {
  const NOW = 1700000000;
  const CUR = `${IMAGE}:${SHA}`;
  const READY_YES = "ready=yes\\nconfig=ok\\ndb=ok version=1/1\\nsmtp=ok\\n";
  const on = { STUB_EPOCH: String(NOW), STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_IMAGE: CUR, STUB_READY_BODY: READY_YES };
  const reasons = (r: ReturnType<typeof wrap>) => {
    const m = /--reasons (\S+)/.exec(r.record ?? "");
    return m ? m[1].split(",") : [];
  };
  const landingExecs = (r: ReturnType<typeof wrap>) => (r.log.match(/^DOCKER exec .*cache-control/gm) ?? []).length;
  beforeEach(() => {
    const f = join(appDir, "last-daily-ok");
    writeFileSync(f, `${NOW - 3600}\n`);
    chmodSync(f, 0o600);
  });

  it("ready=yes, image current, landing ok: its own line, one bounded exec, no reason", () => {
    const r = wrap(["check"], on);
    expect(r.out).toContain("run: mode=check portal_landing=ok\n");
    expect(r.log).toContain("TIMEOUT 15 docker exec ai-digest-portal node -e");
    expect(landingExecs(r)).toBe(1);
    expect(reasons(r)).toEqual([]);
    expect(r.code).toBe(0);
  });
  it.each(["shared_cache", "no_marker", "status_502"])("the word %s: reason portal-landing, exit 1", (w) => {
    const r = wrap(["check"], { ...on, STUB_LANDING_OUT: w });
    expect(r.out).toContain(`run: mode=check portal_landing=${w}\n`);
    expect(reasons(r)).toEqual(["portal-landing"]);
    expect(r.code).toBe(1);
  });
  it("predates: shown, no reason", () => {
    const r = wrap(["check"], { ...on, STUB_LANDING_OUT: "predates" });
    expect(r.out).toContain("run: mode=check portal_landing=predates\n");
    expect(reasons(r)).toEqual([]);
    expect(r.code).toBe(0);
  });
  it("a failing or hostile exec while readiness says yes: unknown and portal-landing", () => {
    const a = wrap(["check"], { ...on, STUB_LANDING_EXIT: "124", STUB_LANDING_OUT: "" });
    expect(a.out).toContain("run: mode=check portal_landing=unknown\n");
    expect(reasons(a)).toEqual(["portal-landing"]);
    const b = wrap(["check"], { ...on, STUB_LANDING_OUT: "ok; rm -rf /" });
    expect(b.out).toContain("run: mode=check portal_landing=unknown\n");
    expect(b.out).not.toMatch(/rm -rf/);
    expect(reasons(b)).toEqual(["portal-landing"]);
  });
  it("ready=no: the landing is read, an unknown answer adds only portal", () => {
    const r = wrap(["check"], { ...on, STUB_READY_BODY: "ready=no\\nconfig=invalid problems=SMTP_PASS\\ndb=ok\\n", STUB_LANDING_EXIT: "1", STUB_LANDING_OUT: "" });
    expect(r.out).toContain("run: mode=check portal_landing=unknown\n");
    expect(reasons(r)).toEqual(["portal"]);
  });
  it("readiness unknown, image other or not enabled: no landing exec and no landing reason", () => {
    const a = wrap(["check"], { ...on, STUB_EXEC_EXIT: "1", STUB_READY_BODY: "", STUB_LANDING_OUT: "shared_cache" });
    expect(landingExecs(a)).toBe(0);
    expect(reasons(a)).toEqual(["portal"]);
    const b = wrap(["check"], { ...on, STUB_PORTAL_IMAGE: `${IMAGE}:${OTHER_SHA}`, STUB_LANDING_OUT: "shared_cache" });
    expect(landingExecs(b)).toBe(0);
    expect(reasons(b)).not.toContain("portal-landing");
    const c = wrap(["check"], { ...on, STUB_PORTAL_ENABLED: "disabled", STUB_LANDING_OUT: "shared_cache" });
    expect(landingExecs(c)).toBe(0);
    expect(c.out).not.toContain("portal_landing=");
  });
  it("the wrapper's landing_js is byte-equal to ad-ops-root's", () => {
    const js = (f: string) => /local landing_js='([^\n]*)'\n/.exec(readFileSync(f, "utf8"))?.[1];
    const wrapper = js(WRAPPER);
    expect(wrapper).toBeDefined();
    expect(wrapper).toBe(js(OPS_ROOT));
  });
});

describe("ai-digest-run check: deploy history, unsupported route, portal after setup, engine readiness", () => {
  const NOW = 1700000000;
  const base = { STUB_EPOCH: String(NOW) };
  const CUR = `${IMAGE}:${SHA}`;
  const on = { ...base, STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_IMAGE: CUR };
  const body = (...extra: string[]) => ["ready=yes", "config=ok", "db=ok version=1/1", "smtp=skipped", ...extra].join("\\n");
  const reasons = (r: ReturnType<typeof wrap>) => {
    const m = /--reasons (\S+)/.exec(r.record ?? "");
    return m ? m[1].split(",") : [];
  };
  beforeEach(() => {
    const f = join(appDir, "last-daily-ok");
    writeFileSync(f, `${NOW - 3600}\n`);
    chmodSync(f, 0o600);
  });
  const history = (...lines: string[]) => writeFileSync(join(appDir, "deploy-history"), lines.join("\n") + "\n");
  const SHORT = SHA.slice(0, 12);
  const OTHER_SHORT = OTHER_SHA.slice(0, 12);

  it("deploy=current when the running tag is the newest in the history", () => {
    history(`100 ${OTHER_SHA}`, `200 ${SHA}`);
    const r = wrap(["check"], base);
    expect(r.out).toContain(`run: mode=check deploy=current app_tag=${SHORT}\n`);
    expect(r.code).toBe(0);
    expect(reasons(r)).toEqual([]);
  });

  it("deploy=older names both 12-hex prefixes, exit 1, reason older-image (also with the portal not enabled)", () => {
    history(`100 ${SHA}`, `200 ${OTHER_SHA}`);
    const r = wrap(["check"], base);
    expect(r.out).toContain(`run: mode=check deploy=older app_tag=${SHORT} newest=${OTHER_SHORT}\n`);
    expect(r.code).toBe(1);
    expect(reasons(r)).toEqual(["older-image"]);
  });

  it.each([
    ["missing file", null],
    ["garbage only", "garbage\n12 not-a-sha\n100 ABCDEF\n"],
    ["empty file", ""],
  ])("%s: deploy=unknown, alarm deploy-unknown", (_n, content) => {
    if (content !== null) writeFileSync(join(appDir, "deploy-history"), content);
    else rmSync(join(appDir, "deploy-history"));
    const r = wrap(["check"], base);
    expect(r.out).toContain("run: mode=check deploy=unknown\n");
    expect(r.code).toBe(1);
    expect(reasons(r)).toEqual(["deploy-unknown"]);
  });

  it("garbage lines around valid ones are ignored; the last valid line is the newest", () => {
    history(`100 ${OTHER_SHA}`, `200 ${SHA}`, "junk line", "300 short");
    expect(wrap(["check"], base).out).toContain("deploy=current");
  });

  it("ready=unsupported (http=401): exit 1, reason portal", () => {
    const r = wrap(["check"], { ...on, STUB_READY_BODY: "http=401" });
    expect(r.out).toContain("ready=unsupported problems=none\n");
    expect(r.code).toBe(1);
    expect(reasons(r)).toEqual(["portal"]);
  });

  it("portal.env present while the unit is not enabled: `portal=not-enabled after-setup`, exit 1, reason portal-after-setup", () => {
    writeFileSync(join(appDir, "portal.env"), "X=1\n");
    const r = wrap(["check"], base);
    expect(r.out).toContain("run: mode=check portal=not-enabled after-setup\n");
    expect(r.code).toBe(1);
    expect(reasons(r)).toEqual(["portal-after-setup"]);
  });

  it("no portal.env and not enabled: the plain line, no alarm", () => {
    const r = wrap(["check"], base);
    expect(r.out).toContain("run: mode=check portal=not-enabled\n");
    expect(r.out).not.toContain("after-setup");
    expect(r.code).toBe(0);
  });

  it("engine_db=DB_TOO_OLD: a line with the words, exit 1, reason engine-db", () => {
    const r = wrap(["check"], { ...on, STUB_READY_BODY: body("engine_db=DB_TOO_OLD", "runs_db=ok version=1/1") });
    expect(r.out).toContain("run: mode=check engine_db=DB_TOO_OLD runs_db=ok chat_db=unknown share_db=unknown chat_reason=unknown chat_bin=unknown settings_db=unknown usage_db=unknown\n");
    expect(r.code).toBe(1);
    expect(reasons(r)).toEqual(["engine-db"]);
  });

  it("runs_db=missing: reason runs-db; both bad: both reasons", () => {
    const a = wrap(["check"], { ...on, STUB_READY_BODY: body("engine_db=ok version=8/8", "runs_db=missing") });
    expect(reasons(a)).toEqual(["runs-db"]);
    const b = wrap(["check"], { ...on, STUB_READY_BODY: body("engine_db=other", "runs_db=not_configured") });
    expect(reasons(b)).toEqual(["engine-db", "runs-db"]);
    expect(b.code).toBe(1);
  });

  it("both ok: the line says ok and nothing alarms", () => {
    const r = wrap(["check"], { ...on, STUB_READY_BODY: body("engine_db=ok version=8/8", "runs_db=ok version=1/1") });
    expect(r.out).toContain("run: mode=check engine_db=ok runs_db=ok chat_db=unknown share_db=unknown chat_reason=unknown chat_bin=unknown settings_db=unknown usage_db=unknown\n");
    expect(r.code).toBe(0);
    expect(reasons(r)).toEqual([]);
  });

  it("no engine lines (an older image): unknown, no reason", () => {
    const r = wrap(["check"], { ...on, STUB_READY_BODY: body() });
    expect(r.out).toContain("run: mode=check engine_db=unknown runs_db=unknown chat_db=unknown share_db=unknown chat_reason=unknown chat_bin=unknown settings_db=unknown usage_db=unknown\n");
    expect(r.code).toBe(0);
    expect(reasons(r)).toEqual([]);
  });

  it("a planted value in an engine line never reaches the output", () => {
    const r = wrap(["check"], { ...on, STUB_READY_BODY: body("engine_db=hunter2 secret value", "runs_db=ok") });
    expect(r.out).not.toContain("secret");
    expect(r.out).toContain("run: mode=check engine_db=other runs_db=ok chat_db=unknown share_db=unknown chat_reason=unknown chat_bin=unknown settings_db=unknown usage_db=unknown\n");
    expect(reasons(r)).toEqual(["engine-db"]);
  });

  describe("ai-digest-run check: settings_db and usage_db words", () => {
    const st = (...l: string[]) => wrap(["check"], { ...on, STUB_READY_BODY: body("engine_db=ok version=8/8", "runs_db=ok version=1/1", ...l) });

    it("the check line ends settings_db=<w> usage_db=<w>; ok and absent are quiet", () => {
      const r = st("usage_db=ok version=1/1", "settings_db=absent");
      expect(r.out).toContain("chat_bin=unknown settings_db=absent usage_db=ok\n");
      expect(r.code).toBe(0);
      expect(reasons(r)).toEqual([]);
    });
    it("a coded settings_db is settings-db and usage_db=write_fault is usage-db", () => {
      const a = st("usage_db=ok", "settings_db=SQLITE_CORRUPT");
      expect(a.out).toContain("settings_db=SQLITE_CORRUPT usage_db=ok\n");
      expect(reasons(a)).toEqual(["settings-db"]);
      const b = st("usage_db=write_fault", "settings_db=ok");
      expect(b.out).toContain("settings_db=ok usage_db=write_fault\n");
      expect(reasons(b)).toEqual(["usage-db"]);
      expect(b.code).toBe(1);
    });
    it("an older image without either line is unknown and quiet", () => {
      const r = st();
      expect(r.out).toContain("settings_db=unknown usage_db=unknown\n");
      expect(reasons(r)).toEqual([]);
    });
    it("planted text never reaches the output", () => {
      const r = st("usage_db=hunter2 secret value", "settings_db=ok;rm");
      expect(r.out).not.toContain("secret");
      expect(r.out).toContain("settings_db=other usage_db=other\n");
    });
  });

  describe("ai-digest-run check: M-3 store words (plan, guests, newsletter, editions)", () => {
    const m3 = (...l: string[]) => wrap(["check"], { ...on, STUB_READY_BODY: body("engine_db=ok version=8/8", "runs_db=ok version=1/1", ...l) });
    const stamp = (n: string) => join(appDir, `${n}-configured`);
    const LINE = (a: string, b: string, c: string, d: string) => `run: mode=check plan_db=${a} guests_db=${b} newsletter_db=${c} editions_db=${d}\n`;

    it("the new line follows the engine line, which stays byte-identical", () => {
      const r = m3("plan_db=ok version=1/1", "guests_db=absent");
      const i = r.out.indexOf("run: mode=check engine_db=ok runs_db=ok chat_db=unknown share_db=unknown chat_reason=unknown chat_bin=unknown settings_db=unknown usage_db=unknown\n");
      expect(i).toBeGreaterThanOrEqual(0);
      const j = r.out.indexOf(LINE("ok", "absent", "unknown", "unknown"));
      expect(j).toBeGreaterThan(i);
      expect(r.out.slice(i, j).split("\n").filter((l) => l.startsWith("run: mode=check")).length).toBe(1);
      expect(reasons(r)).toEqual([]);
    });

    it("a previous image (no lines): unknown, quiet, no stamp", () => {
      const r = m3();
      expect(r.out).toContain(LINE("unknown", "unknown", "unknown", "unknown"));
      expect(reasons(r)).toEqual([]);
      expect(existsSync(stamp("guests"))).toBe(false);
      expect(existsSync(stamp("newsletter"))).toBe(false);
    });

    it("a coded word is its own <name>-db reason; DB_TOO_OLD and absent are quiet", () => {
      const r = m3("plan_db=SQLITE_CORRUPT", "guests_db=DB_TOO_NEW", "newsletter_db=error", "editions_db=other");
      expect(r.out).toContain(LINE("SQLITE_CORRUPT", "DB_TOO_NEW", "error", "other"));
      expect(reasons(r)).toEqual(["plan-db", "guests-db", "newsletter-db", "editions-db"]);
      expect(r.code).toBe(1);
      const q = m3("plan_db=DB_TOO_OLD", "guests_db=absent", "newsletter_db=absent", "editions_db=ok");
      expect(reasons(q)).toEqual([]);
    });

    it("ok writes the guests and newsletter stamps; absent after a stamp is guests-lost / newsletter-lost", () => {
      m3("guests_db=ok version=1/1", "newsletter_db=ok version=1/1");
      expect(existsSync(stamp("guests"))).toBe(true);
      expect(existsSync(stamp("newsletter"))).toBe(true);
      const r = m3("guests_db=absent", "newsletter_db=absent");
      expect(reasons(r)).toEqual(["guests-lost", "newsletter-lost"]);
      expect(r.code).toBe(1);
    });

    it("absent without a stamp, or with a symlink stamp, is quiet", () => {
      expect(reasons(m3("guests_db=absent", "newsletter_db=absent"))).toEqual([]);
      const d = join(appDir, "elsewhere");
      writeFileSync(d, "1\n");
      symlinkSync(d, stamp("guests"));
      expect(reasons(m3("guests_db=absent"))).toEqual([]);
    });

    it("unknown never alarms and never touches a stamp", () => {
      writeFileSync(stamp("guests"), "1\n");
      const before = readFileSync(stamp("guests"), "utf8");
      const r = m3("guests_db=unknown", "newsletter_db=unknown");
      expect(reasons(r)).toEqual([]);
      expect(existsSync(stamp("newsletter"))).toBe(false);
      expect(readFileSync(stamp("guests"), "utf8")).toBe(before);
    });

    it("a stamp that cannot be written (a directory in the way) is stamp-failed", () => {
      mkdirSync(stamp("guests"));
      const r = m3("guests_db=ok");
      expect(r.out).toContain("run: mode=check stamp=failed name=guests-configured\n");
      expect(reasons(r)).toContain("stamp-failed");
    });
  });

  describe("ai-digest-run check: demo_db (OB-436)", () => {
    const demo = (...l: string[]) => wrap(["check"], { ...on, STUB_READY_BODY: body("engine_db=ok version=8/8", "runs_db=ok version=1/1", ...l) });
    const stamp = () => join(appDir, "demo-configured");

    it("its own line follows the four-field M-3 line, which stays byte-identical", () => {
      const r = demo("plan_db=ok version=1/1", "demo_db=ok version=1/1");
      const m3 = "run: mode=check plan_db=ok guests_db=unknown newsletter_db=unknown editions_db=unknown\n";
      const i = r.out.indexOf(m3);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(r.out.slice(i + m3.length).startsWith("run: mode=check demo_db=ok\n")).toBe(true);
      expect(reasons(r)).toEqual([]);
    });

    it("a coded word is demo-db; absent and DB_TOO_OLD are quiet; no line prints unknown", () => {
      const r = demo("demo_db=SQLITE_CORRUPT");
      expect(r.out).toContain("run: mode=check demo_db=SQLITE_CORRUPT\n");
      expect(reasons(r)).toEqual(["demo-db"]);
      expect(r.code).toBe(1);
      expect(reasons(demo("demo_db=absent"))).toEqual([]);
      expect(reasons(demo("demo_db=DB_TOO_OLD"))).toEqual([]);
      const q = demo();
      expect(q.out).toContain("run: mode=check demo_db=unknown\n");
      expect(reasons(q)).toEqual([]);
    });

    it("ok writes the stamp; absent after it is demo-lost; unknown leaves it alone", () => {
      demo("demo_db=ok version=1/1");
      expect(existsSync(stamp())).toBe(true);
      const r = demo("demo_db=absent");
      expect(reasons(r)).toEqual(["demo-lost"]);
      expect(r.code).toBe(1);
      const before = readFileSync(stamp(), "utf8");
      expect(reasons(demo("demo_db=unknown"))).toEqual([]);
      expect(readFileSync(stamp(), "utf8")).toBe(before);
    });

    it("absent without a stamp is quiet and writes none", () => {
      expect(reasons(demo("demo_db=absent"))).toEqual([]);
      expect(existsSync(stamp())).toBe(false);
    });
  });

  describe("ai-digest-run check: chat_db, share_db and chat words", () => {
    const chat = (...l: string[]) => wrap(["check"], { ...on, STUB_READY_BODY: body("engine_db=ok version=8/8", "runs_db=ok version=1/1", ...l) });

    it("parses the words into the check line, no alarm for absent, DB_TOO_OLD and no_token", () => {
      const r = chat("chat_db=absent", "share_db=DB_TOO_OLD", "chat=disabled reason=no_token bin=found");
      expect(r.out).toContain("run: mode=check engine_db=ok runs_db=ok chat_db=absent share_db=DB_TOO_OLD chat_reason=no_token chat_bin=found settings_db=unknown usage_db=unknown\n");
      expect(r.code).toBe(0);
      expect(reasons(r)).toEqual([]);
    });

    it("chat=enabled has reason none; a coded chat_db or share_db is chat-db / share-db", () => {
      const r = chat("chat_db=SQLITE_CORRUPT", "share_db=other", "chat=enabled bin=found");
      expect(r.out).toContain("chat_db=SQLITE_CORRUPT share_db=other chat_reason=none chat_bin=found settings_db=unknown usage_db=unknown\n");
      expect(reasons(r)).toEqual(["chat-db", "share-db"]);
      expect(r.code).toBe(1);
    });

    it("reason=api_key or bin=missing is chat-config (once)", () => {
      expect(reasons(chat("chat=disabled reason=api_key bin=found"))).toEqual(["chat-config"]);
      expect(reasons(chat("chat=disabled reason=api_key bin=missing"))).toEqual(["chat-config"]);
      expect(reasons(chat("chat=disabled reason=no_binary bin=missing"))).toEqual(["chat-config"]);
    });

    it("an old chat= line (no bin) is unknown and quiet; planted text never reaches the output", () => {
      const old = chat("chat=disabled");
      expect(old.out).toContain("chat_reason=none chat_bin=unknown settings_db=unknown usage_db=unknown\n");
      expect(reasons(old)).toEqual([]);
      const planted = chat("chat_db=hunter2 secret value", "chat=enabled bin=hunter2 secret");
      expect(planted.out).not.toContain("secret");
      expect(planted.out).toContain("chat_db=other");
    });
  });
});

describe("ai-digest-run check: backup disabled after setup", () => {
  const NOW = 1700000000;
  const base = { STUB_EPOCH: String(NOW) };
  const put = (path: string) => {
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, `${NOW - 3600}\n`);
    chmodSync(path, 0o600);
  };
  beforeEach(() => put(join(appDir, "last-daily-ok")));

  it.each([
    ["backup stamp", () => put(join(appDir, "last-backup-ok"))],
    ["pull stamp", () => put(join(dir, "pull", "last-pull"))],
  ])("timer not enabled with the %s present: `after-setup`, exit 1", (_n, mk) => {
    mk();
    const r = wrap(["check"], base);
    expect(r.out).toContain("run: mode=check backup=not-enabled after-setup\n");
    expect(r.code).toBe(1);
  });

  it("timer not enabled with no stamp: the plain line, exit 0", () => {
    const r = wrap(["check"], base);
    expect(r.out).toContain("run: mode=check backup=not-enabled\n");
    expect(r.out).not.toContain("after-setup");
    expect(r.code).toBe(0);
  });
});

describe("ai-digest-run alert", () => {
  it("reads the failed invocation's journal and pipes its last 5000 lines to notify-failure on stdin", () => {
    const r = wrap(["alert", "ai-digest-daily.service"], {
      MONITOR_INVOCATION_ID: INVOCATION,
      MONITOR_EXIT_STATUS: "1",
      STUB_JOURNAL_LINES: "6000",
    });
    expect(r.code).toBe(0);
    expect(r.log).toContain(`JOURNALCTL _SYSTEMD_INVOCATION_ID=${INVOCATION} -o cat --no-pager`);
    const line = runFor(r, "notify-failure");
    expect(line).toContain(" -i ");
    expect(line).toContain("notify-failure --unit ai-digest-daily.service --status 1");
    expect(line).not.toContain("/srv/ai-digest");
    const stdin = readFileSync(join(dir, "stdin-notify-failure"), "utf8").trimEnd().split("\n");
    // the unit's end state is the first line, then the last 5000 journal lines
    expect(stdin).toHaveLength(5001);
    expect(stdin[0]).toMatch(/^run: mode=alert unit=ai-digest-daily\.service /);
    expect(stdin[5000]).toBe("journal line 6000");
    expect(stdin[1]).toBe("journal line 1001");
    expect(r.log).not.toContain("FLOCK");
  });

  it("the first stdin line and the output carry the unit's end state; junk values become `other`", () => {
    const state = "run: mode=alert unit=ai-digest-portal.service active=failed result=exit-code nrestarts=2";
    const r = wrap(["alert", "ai-digest-portal.service"], { MONITOR_INVOCATION_ID: INVOCATION, MONITOR_EXIT_STATUS: "1" });
    expect(r.out).toContain(`${state}\n`);
    expect(readFileSync(join(dir, "stdin-notify-failure"), "utf8").split("\n")[0]).toBe(state);
    expect(r.log).toContain("SYSTEMCTL show");
    const j = wrap(["alert", "ai-digest-portal.service"], {
      MONITOR_INVOCATION_ID: INVOCATION,
      STUB_SHOW_ACTIVE: "Fail ed; rm -rf",
      STUB_SHOW_RESULT: "",
      STUB_SHOW_NRESTARTS: "two",
    });
    expect(j.out).toContain("run: mode=alert unit=ai-digest-portal.service active=other result=other nrestarts=other\n");
    expect(readFileSync(join(dir, "stdin-notify-failure"), "utf8").split("\n")[0]).toBe(
      "run: mode=alert unit=ai-digest-portal.service active=other result=other nrestarts=other",
    );
    // the fallback branch (no invocation id) starts with it too
    const f = wrap(["alert", "ai-digest-friday.service"]);
    expect(readFileSync(join(dir, "stdin-notify-failure"), "utf8").split("\n")[0]).toMatch(/^run: mode=alert unit=ai-digest-friday\.service active=/);
    expect(f.code).toBe(0);
  });

  it("names the mail container after the failed unit, so two alerts never remove each other's container", () => {
    const a = wrap(["alert", "ai-digest-daily.service"]);
    expect(runFor(a, "notify-failure")).toContain("--name ai-digest-run-notify-failure-ai-digest-daily ");
    expect(a.log).toContain("DOCKER rm -f ai-digest-run-notify-failure-ai-digest-daily");
    const b = wrap(["alert", "ai-digest-check.service"]);
    expect(runFor(b, "notify-failure")).toContain("--name ai-digest-run-notify-failure-ai-digest-check ");
  });

  it("mails a failure of the portal unit (its OnFailure= starts this alert)", () => {
    const r = wrap(["alert", "ai-digest-portal.service"], { MONITOR_INVOCATION_ID: INVOCATION, MONITOR_EXIT_STATUS: "1" });
    expect(r.code).toBe(0);
    expect(runFor(r, "notify-failure")).toContain("notify-failure --unit ai-digest-portal.service --status 1");
    expect(runFor(r, "notify-failure")).toContain("--name ai-digest-run-notify-failure-ai-digest-portal ");
  });

  it("mails a failure of the backup unit", () => {
    const r = wrap(["alert", "ai-digest-backup.service"], { MONITOR_INVOCATION_ID: INVOCATION, MONITOR_EXIT_STATUS: "3" });
    expect(r.code).toBe(0);
    expect(runFor(r, "notify-failure")).toContain("notify-failure --unit ai-digest-backup.service --status 3");
  });

  it("without MONITOR_INVOCATION_ID it falls back to the unit's recent journal and says so", () => {
    const r = wrap(["alert", "ai-digest-friday.service"]);
    expect(r.log).toContain("JOURNALCTL -u ai-digest-friday.service --since -6h -n 300 -o cat --no-pager");
    expect(r.out).toMatch(/run: mode=alert .*MONITOR_INVOCATION_ID.*not started by OnFailure= or systemd < 251/);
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

describe("ai-digest-run daily alert policy, stamp and capture", () => {
  const STEPS = ["check-mail", "fetch", "transcripts", "summarise", "newsletter", "demo"];
  const stampFile = () => join(appDir, "last-daily-ok");
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily alert=")) ?? "";

  it("all exits 0: alert=no, exit 0, one epoch line stamp (mode 600), no temp or capture file left", () => {
    const r = wrap(["daily"], { STUB_EPOCH: "1700000123" });
    expect(r.code).toBe(0);
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
    expect(readFileSync(stampFile(), "utf8")).toBe("1700000123\n");
    expect(statSync(stampFile()).mode & 0o777).toBe(0o600);
    expect(readdirSync(appDir).filter((f) => f.startsWith(".run-out.") || f.startsWith(".stamp."))).toEqual([]);
    expect(r.out.split("\n").filter(Boolean).pop()).toBe("run: mode=daily exit=0");
  });

  it("transcripts or fetch exit 1 from single items: no alert, exit 1, stamp written", () => {
    const cases: Record<string, string>[] = [
      { STUB_EXIT_transcripts: "1", STUB_OUT_transcripts: "transcripts: 2 videos, 1 blocked\n" },
      { STUB_EXIT_fetch: "1", STUB_OUT_fetch: "fetch: 2/3 channels ok, 1 failed; 4 new (3 accepted) truncated=0\n" },
      { STUB_EXIT_summarise: "1", STUB_OUT_summarise: "failed video=x class=item\n" },
    ];
    for (const env of cases) {
      const r = wrap(["daily"], env);
      expect(alertLine(r), JSON.stringify(env)).toBe("run: mode=daily alert=no");
      expect(r.code).toBe(1);
      expect(r.out).toContain("run: mode=daily exit=1");
      expect(existsSync(stampFile())).toBe(true);
      rmSync(stampFile());
    }
  });

  it.each([
    ["transcripts", "transcripts-stopped"],
    ["summarise", "summarise-stopped"],
  ])("%s exit 1 with a stopped: line alerts (%s), exit 2, stamp untouched", (step, reason) => {
    writeFileSync(stampFile(), "42\n");
    const r = wrap(["daily"], {
      [`STUB_EXIT_${step}`]: "1",
      [`STUB_OUT_${step}`]: "ok line\nstopped: 3 failures in a row not_tried=4\n",
    });
    expect(alertLine(r)).toBe(`run: mode=daily alert=yes reasons=${reason}`);
    expect(r.code).toBe(2);
    expect(r.out).toContain("run: mode=daily exit=2");
    expect(readFileSync(stampFile(), "utf8")).toBe("42\n");
  });

  it("fetch with 0/3 channels ok alerts; 1/3 channels ok does not", () => {
    const a = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_OUT_fetch: "fetch: 0/3 channels ok, 3 failed; 0 new (0 accepted) truncated=0\n" });
    expect(alertLine(a)).toBe("run: mode=daily alert=yes reasons=fetch-all-failed");
    expect(a.code).toBe(2);
    const b = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_OUT_fetch: "fetch: 1/3 channels ok, 2 failed; 0 new (0 accepted) truncated=0\n" });
    expect(alertLine(b)).toBe("run: mode=daily alert=no");
    expect(b.code).toBe(1);
  });

  it("fetch with 0/0 channels ok does not alert; 0/7 unprefixed alerts; 10/10 does not", () => {
    const z = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_OUT_fetch: "fetch: 0/0 channels ok, 0 failed; 0 new (0 accepted) truncated=0\n" });
    expect(alertLine(z)).toBe("run: mode=daily alert=no");
    expect(z.code).toBe(1);
    const a = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_OUT_fetch: "0/7 channels ok, 7 failed; 0 new (0 accepted) truncated=0\n" });
    expect(alertLine(a)).toBe("run: mode=daily alert=yes reasons=fetch-all-failed");
    const t = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_OUT_fetch: "fetch: 10/10 channels ok, 0 failed; 0 new (0 accepted) truncated=0\n" });
    expect(alertLine(t)).toBe("run: mode=daily alert=no");
  });

  it("fetch with 0/N feeds ok alerts fetch-blogs-failed; 1/3 and 0/0 feeds ok do not", () => {
    const channelsOk = "fetch: 2/3 channels ok, 1 failed; 4 new (3 accepted) truncated=0\n";
    const a = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_OUT_fetch: `blogs: 0/3 feeds ok, 3 failed; 0 new (0 accepted) incomplete=0 page=0\n${channelsOk}` });
    expect(alertLine(a)).toBe("run: mode=daily alert=yes reasons=fetch-blogs-failed");
    expect(a.code).toBe(2);
    const b = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_OUT_fetch: `blogs: 1/3 feeds ok, 2 failed; 0 new (0 accepted) incomplete=0 page=0\n${channelsOk}` });
    expect(alertLine(b)).toBe("run: mode=daily alert=no");
    const c = wrap(["daily"], { STUB_EXIT_fetch: "1", STUB_OUT_fetch: `blogs: 0/0 feeds ok, 0 failed; 0 new (0 accepted) incomplete=0 page=0\n${channelsOk}` });
    expect(alertLine(c)).toBe("run: mode=daily alert=no");
    const d = wrap(["daily"], {
      STUB_EXIT_fetch: "1",
      STUB_OUT_fetch: "blogs: 0/3 feeds ok, 3 failed; 0 new (0 accepted) incomplete=0 page=0\nfetch: 0/3 channels ok, 3 failed; 0 new (0 accepted) truncated=0\n",
    });
    expect(alertLine(d)).toBe("run: mode=daily alert=yes reasons=fetch-all-failed,fetch-blogs-failed");
  });

  it("check-mail exit 1 alerts with reason check-mail, exit 2; later steps still run", () => {
    const r = wrap(["daily"], { STUB_EXIT_check_mail: "1", STUB_OUT_check_mail: "check-mail: failed | connect ECONNREFUSED\n" });
    expect(r.steps).toEqual(STEPS);
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=check-mail");
    expect(r.code).toBe(2);
    expect(existsSync(stampFile())).toBe(false);
  });

  it("newsletter-prune exit 1 or 2 is the advisory reason newsletter-prune (never newsletter-prune-exit<rc>); the stamp is still written; later steps are none", () => {
    for (const rc of ["1", "2", "137"]) {
      const r = wrap(["daily"], { STUB_EXIT_newsletter: rc });
      expect(r.steps).toEqual([...STEPS]);
      expect(alertLine(r), rc).toBe("run: mode=daily alert=yes reasons=newsletter-prune");
      expect(r.out).not.toContain("newsletter-prune-exit");
      expect(existsSync(stampFile()), rc).toBe(true);
      expect(r.code, rc).toBe(2);
    }
  });

  it("newsletter-prune exit 0 leaves today's alert line and exit unchanged", () => {
    const r = wrap(["daily"]);
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
    expect(r.code).toBe(0);
    expect(runFor(r, "newsletter")).toContain(`${IMAGE}:${SHA} newsletter prune`);
    expect(runFor(r, "newsletter")).not.toContain("--env-file");
  });

  it("demo-prune runs after newsletter-prune; exit 1 or 2 is the advisory reason demo-prune (never demo-prune-exit<rc>); the stamp is still written", () => {
    for (const rc of ["1", "2", "137"]) {
      const r = wrap(["daily"], { STUB_EXIT_demo: rc });
      expect(r.steps).toEqual([...STEPS]);
      expect(r.steps.indexOf("demo")).toBe(r.steps.indexOf("newsletter") + 1);
      expect(alertLine(r), rc).toBe("run: mode=daily alert=yes reasons=demo-prune");
      expect(r.out).not.toContain("demo-prune-exit");
      expect(existsSync(stampFile()), rc).toBe(true);
      expect(r.code, rc).toBe(2);
    }
  });

  it("an image that predates `demo` (unknown command, exit 1) is the reason demo-prune, never demo-prune-exit1", () => {
    const r = wrap(["daily"], { STUB_EXIT_demo: "1", STUB_OUT_demo: "Unknown command: demo. Usage: fetch | add-source <url>\n" });
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=demo-prune");
    expect(r.out).not.toContain("demo-prune-exit");
    expect(existsSync(stampFile())).toBe(true);
  });

  it("demo-prune exit 0 leaves today's alert line and exit unchanged, with no env-file", () => {
    const r = wrap(["daily"]);
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
    expect(r.code).toBe(0);
    expect(runFor(r, "demo")).toContain(`${IMAGE}:${SHA} demo prune`);
    expect(runFor(r, "demo")).not.toContain("--env-file");
  });

  it("old image: check-mail answers Unknown command with exit 2: loud alert, no stamp", () => {
    const r = wrap(["daily"], { STUB_EXIT_check_mail: "2", STUB_OUT_check_mail: "Unknown command: check-mail. Usage: fetch\n" });
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=check-mail-exit2");
    expect(r.code).toBe(2);
    expect(existsSync(stampFile())).toBe(false);
  });

  it("any step exit 2 or a timeout 124 alerts with <step>-exit<rc>", () => {
    const a = wrap(["daily"], { STUB_EXIT_fetch: "2" });
    expect(alertLine(a)).toBe("run: mode=daily alert=yes reasons=fetch-exit2");
    const b = wrap(["daily"], { STUB_EXIT_summarise: "124" });
    expect(alertLine(b)).toBe("run: mode=daily alert=yes reasons=summarise-exit124");
    expect(b.code).toBe(2);
    expect(existsSync(stampFile())).toBe(false);
  });

  it("an invalid proxy file alerts (transcripts-skipped) and keeps exit 3", () => {
    writeProxy("http://8.8.8.8:3128");
    const r = wrap(["daily"]);
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=transcripts-skipped");
    expect(r.code).toBe(3);
    expect(existsSync(stampFile())).toBe(false);
  });

  it.each(["transcripts", "summarise"])("%s exit 1 with record=failed or count=failed alerts as db-write (review F2)", (step) => {
    for (const line of ["video=abc record=failed | SQLITE_BUSY", "video=abc count=failed | disk I/O error"]) {
      const r = wrap(["daily"], { [`STUB_EXIT_${step}`]: "1", [`STUB_OUT_${step}`]: `${line}\n` });
      expect(alertLine(r), line).toBe("run: mode=daily alert=yes reasons=db-write");
      expect(r.code).toBe(2);
      expect(existsSync(stampFile())).toBe(false);
    }
  });

  it("several reasons are joined by commas", () => {
    const r = wrap(["daily"], { STUB_EXIT_check_mail: "1", STUB_EXIT_fetch: "2" });
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=check-mail,fetch-exit2");
  });

  it("a failing mktemp is a wrapper failure: exit 3, never 1 (review F1)", () => {
    const r = wrap(["daily"], { STUB_MKTEMP_FAIL: "1" });
    expect(r.code).toBe(3);
    expect(r.out).toMatch(/run: mode=daily (wrapper error|.*failed)/);
  });

  it("an unguarded command failing under set -e (exit 1) is mapped by the EXIT trap to 3, never 1 (review F1)", () => {
    const r = wrap(["daily"], { STUB_FIND_FAIL: "1" });
    expect(r.code).toBe(3);
    expect(r.out).toContain("run: mode=daily wrapper error (exit 1)");
    expect(r.steps).toEqual([]);
  });

  it("a failing tee behind a docker exit 0 is a wrapper failure: exit 3 (review F1)", () => {
    const r = wrap(["daily"], { STUB_TEE_FAIL: "1" });
    expect(r.code).toBe(3);
    expect(existsSync(stampFile())).toBe(false);
  });

  it("a killed run's .run-out and stamp temp files are swept under the lock", () => {
    writeFileSync(join(appDir, ".run-out.x"), "old\n");
    writeFileSync(join(appDir, ".stamp.x"), "old\n");
    wrap(["daily"]);
    expect(existsSync(join(appDir, ".run-out.x"))).toBe(false);
    expect(existsSync(join(appDir, ".stamp.x"))).toBe(false);
  });

  it("friday and check keep exit = worst step and never write the stamp", () => {
    const f = wrap(["friday"], { STUB_EXIT_build_digest: "1" });
    expect(f.code).toBe(1);
    const c = wrap(["check"], { STUB_EXIT_check_sent: "1" });
    expect(c.code).toBe(1);
    expect(existsSync(stampFile())).toBe(false);
  });

  it("alert_container and step share the same hardened flag set", () => {
    const d = wrap(["daily"]);
    const a = wrap(["alert", "ai-digest-daily.service"], { MONITOR_INVOCATION_ID: INVOCATION });
    const set =
      "--pull never --read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000 --cap-drop ALL --security-opt no-new-privileges --memory 2g --pids-limit 512 -e CLAUDE_CONFIG_DIR=/home/node/.claude -e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1";
    for (const line of [runFor(d, "fetch"), runFor(a, "notify-failure")]) expect(line).toContain(set);
    expect(d.err).toContain("--pids-limit 512");
  });
});

describe("ai-digest-run backup", () => {
  const NAME = "ai-digest-20261112T023000Z";
  const stagingDir = () => join(appDir, "root", "backup-staging");
  const snap = () => join(stagingDir(), NAME);
  const store = () => join(appDir, "backups");
  const stampFile = () => join(appDir, "last-backup-ok");
  const sha = (text: string) => createHash("sha256").update(text).digest("hex");
  const FILES: Record<string, string> = {
    "data/ai-digest.db": "SQLite format 3 snapshot bytes",
    "sources.yaml": "channels: []\n",
    "digest/2026-W45.md": "# digest\n",
    meta: `name=${NAME}\nuser_version=8\n`,
  };
  const sumsOf = (files: Record<string, string>) =>
    Object.entries(files)
      .map(([f, c]) => `${sha(c)}  ${f}\n`)
      .join("");

  /** Writes what the engine step leaves behind in staging (the docker stub itself writes nothing). */
  function stageSnapshot(opts: { name?: string; files?: Record<string, string>; sums?: string } = {}) {
    const name = opts.name ?? NAME;
    const files = opts.files ?? FILES;
    const root = join(stagingDir(), name);
    for (const [f, c] of Object.entries(files)) {
      mkdirSync(join(root, f, ".."), { recursive: true });
      writeFileSync(join(root, f), c);
    }
    writeFileSync(join(root, "SHA256SUMS"), opts.sums ?? sumsOf(files));
    return root;
  }
  const tree = (root: string): string[] => {
    const out: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else out.push(p.slice(root.length + 1));
      }
    };
    walk(root);
    return out.sort();
  };
  const storeNames = () => readdirSync(store()).sort();
  const line = (r: ReturnType<typeof wrap>, prefix: string) => r.out.split("\n").find((l) => l.startsWith(prefix)) ?? "";

  beforeEach(() => {
    mkdirSync(store(), { recursive: true });
  });

  it("a symlink to a directory at last-backup-ok is replaced by a file; nothing lands in the linked directory (daily-guardian)", () => {
    const d = join(dir, "linked-backup");
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d);
    symlinkSync(d, stampFile());
    stageSnapshot();
    const r = wrap(["backup"]);
    expect(r.code).toBe(0);
    expect(lstatSync(stampFile()).isFile()).toBe(true);
    expect(readdirSync(d)).toEqual([]);
  });

  it("runs one hardened container with the root mount, no env-file, no proxy and argv backup, under a 600 s lock", () => {
    writeProxy(PROXY);
    rmSync(join(appDir, "secrets.env"));
    stageSnapshot();
    const r = wrap(["backup"]);
    expect(r.code).toBe(0);
    expect(r.steps).toEqual(["backup"]);
    const l = runFor(r, "backup");
    for (const flag of [
      "--rm --name ai-digest-run-backup --pull never --read-only",
      "--tmpfs /tmp:rw,exec,nosuid,nodev,size=256m",
      "--cap-drop ALL --security-opt no-new-privileges --memory 2g --pids-limit 512",
      `-v ${appDir}/root:/srv/ai-digest`,
    ]) {
      expect(l, flag).toContain(flag);
    }
    expect(l).toMatch(new RegExp(`${IMAGE}:${SHA} backup$`));
    expect(l).not.toContain("--env-file");
    expect(r.envfiles).toEqual([]);
    expect(r.log).toContain("FLOCK -w 600");
    expect(r.log).toContain("TIMEOUT --kill-after=30 300 docker run");
    expect(r.log + r.out).not.toContain("pxsecret99");
  });

  it("publishes the staged snapshot under backups/<name>, removes staging, stamps one epoch line, prints the published line", () => {
    stageSnapshot();
    const r = wrap(["backup"], { STUB_EPOCH: "1700000456" });
    expect(r.code).toBe(0);
    expect(tree(join(store(), NAME))).toEqual(
      ["SHA256SUMS", "data/ai-digest.db", "digest/2026-W45.md", "meta", "sources.yaml"],
    );
    for (const [f, c] of Object.entries(FILES)) expect(readFileSync(join(store(), NAME, f), "utf8"), f).toBe(c);
    expect(existsSync(snap())).toBe(false);
    expect(readFileSync(stampFile(), "utf8")).toBe("1700000456\n");
    expect(statSync(stampFile()).mode & 0o777).toBe(0o600);
    expect(line(r, "run: mode=backup published=")).toBe(`run: mode=backup published=${NAME} kept=1`);
    expect(r.out.split("\n").filter(Boolean).pop()).toBe("run: mode=backup exit=0");
    expect(statSync(join(store(), NAME)).mode & 0o777).toBe(0o750);
    expect(statSync(join(store(), NAME, "data", "ai-digest.db")).mode & 0o777).toBe(0o640);
    expect(storeNames()).toEqual([NAME]);
  });

  it("a store skipped as too new: published and stamped, then an alarm (exit 2, reason backup-too-new) — impl-review", () => {
    stageSnapshot();
    const r = wrap(["backup"], {
      STUB_EPOCH: "1700000456",
      STUB_OUT_backup: `backup: name=${NAME} user_version=8 integrity=ok db_bytes=1 files=5\nbackup: skipped=settings,chat reason=too_new\n`,
    });
    expect(r.code).toBe(2);
    expect(existsSync(join(store(), NAME))).toBe(true);
    expect(readFileSync(stampFile(), "utf8")).toBe("1700000456\n");
    expect(line(r, "run: mode=backup skipped=")).toBe("run: mode=backup skipped=settings,chat reason=too_new alert=yes");
    expect(r.out.split("\n").filter(Boolean).pop()).toBe("run: mode=backup exit=2");
  });

  it("an odd skipped line (not the engine's grammar) is no alarm word; a clean run has no skipped line", () => {
    stageSnapshot();
    const odd = wrap(["backup"], { STUB_OUT_backup: "backup: skipped=Settings;rm reason=too_new\n" });
    expect(odd.code).toBe(0);
    expect(line(odd, "run: mode=backup skipped=")).toBe("");
  });

  it("publishes a snapshot made from a data-store root", async () => {
    const base = join(appDir, "root");
    mkdirSync(join(base, "data"), { recursive: true });
    const stored = "youtube: []\nblogs: []\n# data store\n";
    writeFileSync(join(base, "sources.yaml"), "# root seed\n");
    writeFileSync(join(base, "data", "sources.yaml"), stored);
    openDatabase(join(base, "data", "ai-digest.db")).close();
    const code = await runBackup({ root: base, now: () => new Date("2026-11-12T02:30:00Z"), out: () => {}, err: () => {} }, []);
    expect(code).toBe(0);
    const r = wrap(["backup"]);
    expect(r.code).toBe(0);
    expect(tree(join(store(), NAME))).toEqual(["SHA256SUMS", "data/ai-digest.db", "meta", "sources.yaml"]);
    expect(readFileSync(join(store(), NAME, "sources.yaml"), "utf8")).toBe(stored);
    expect(line(r, "run: mode=backup published=")).toBe(`run: mode=backup published=${NAME} kept=1`);
  });

  it("publishes a snapshot that also carries data/chat.db (optional name), with its sums line checked", () => {
    stageSnapshot({ files: { ...FILES, "data/chat.db": "SQLite format 3 chat bytes" } });
    const r = wrap(["backup"]);
    expect(r.code).toBe(0);
    expect(tree(join(store(), NAME))).toEqual(
      ["SHA256SUMS", "data/chat.db", "data/ai-digest.db", "digest/2026-W45.md", "meta", "sources.yaml"].sort(),
    );
    expect(readFileSync(join(store(), NAME, "data", "chat.db"), "utf8")).toBe("SQLite format 3 chat bytes");
    expect(statSync(join(store(), NAME, "data", "chat.db")).mode & 0o777).toBe(0o640);
  });

  it("publishes a snapshot that also carries data/share.db (optional name), and one without it still publishes", () => {
    stageSnapshot({ files: { ...FILES, "data/share.db": "SQLite format 3 share bytes" } });
    const r = wrap(["backup"]);
    expect(r.code).toBe(0);
    expect(tree(join(store(), NAME))).toContain("data/share.db");
    expect(readFileSync(join(store(), NAME, "data", "share.db"), "utf8")).toBe("SQLite format 3 share bytes");
  });

  it("publishes a snapshot that also carries data/settings.db (optional name), and one without it still publishes", () => {
    stageSnapshot({ files: { ...FILES, "data/settings.db": "SQLite format 3 settings bytes" } });
    const r = wrap(["backup"]);
    expect(r.code).toBe(0);
    expect(tree(join(store(), NAME))).toContain("data/settings.db");
    expect(readFileSync(join(store(), NAME, "data", "settings.db"), "utf8")).toBe("SQLite format 3 settings bytes");
  });

  it("publishes a snapshot that also carries data/usage.db (optional name), and one without it still publishes", () => {
    stageSnapshot({ files: { ...FILES, "data/usage.db": "SQLite format 3 usage bytes" } });
    const r = wrap(["backup"]);
    expect(r.code).toBe(0);
    expect(tree(join(store(), NAME))).toContain("data/usage.db");
    expect(readFileSync(join(store(), NAME, "data", "usage.db"), "utf8")).toBe("SQLite format 3 usage bytes");
  });

  it("only the backup step carries AI_DIGEST_BACKUP_USAGE=1 (the opt-in), never another step", () => {
    stageSnapshot();
    const b = wrap(["backup"]);
    expect(runFor(b, "backup")).toContain("-e AI_DIGEST_BACKUP_USAGE=1");
    expect(b.runs.filter((l) => l.includes("ai-digest-run-backup") && !l.includes("-e AI_DIGEST_BACKUP_USAGE=1"))).toEqual([]);
    const d = wrap(["daily"]);
    expect(d.runs.join("\n")).not.toContain("AI_DIGEST_BACKUP_USAGE");
  });

  describe("the people backup flag (newsletter-signup)", () => {
    const peopleFile = () => join(appDir, "backup-people");
    const peopleLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=backup people=")) ?? "";
    const flagged = (r: ReturnType<typeof wrap>) => runFor(r, "backup").includes("-e AI_DIGEST_BACKUP_PEOPLE=1");

    it("no enable file: people=disabled and the backup step is exactly today's (usage flag only)", () => {
      stageSnapshot();
      const r = wrap(["backup"]);
      expect(peopleLine(r)).toBe("run: mode=backup people=disabled");
      expect(flagged(r)).toBe(false);
      expect(runFor(r, "backup")).toContain("-e AI_DIGEST_BACKUP_USAGE=1");
    });

    it("a root-owned 0600 regular file enables the flag on the backup step only", () => {
      stageSnapshot();
      writeFileSync(peopleFile(), "");
      chmodSync(peopleFile(), 0o600);
      const r = wrap(["backup"]);
      expect(peopleLine(r)).toBe("run: mode=backup people=enabled");
      expect(flagged(r)).toBe(true);
      expect(r.runs.filter((l) => !l.includes("ai-digest-run-backup") && l.includes("AI_DIGEST_BACKUP_PEOPLE"))).toEqual([]);
      expect(wrap(["daily"]).runs.join("\n")).not.toContain("AI_DIGEST_BACKUP_PEOPLE");
    });

    it.each([
      ["a group-readable file", () => { writeFileSync(peopleFile(), ""); chmodSync(peopleFile(), 0o640); }],
      ["an other-readable file", () => { writeFileSync(peopleFile(), ""); chmodSync(peopleFile(), 0o604); }],
      ["a symlink", () => { writeFileSync(join(appDir, "elsewhere"), ""); chmodSync(join(appDir, "elsewhere"), 0o600); symlinkSync(join(appDir, "elsewhere"), peopleFile()); }],
      ["a directory", () => { mkdirSync(peopleFile()); }],
    ])("%s is people=invalid and the flag stays off", (_n, make) => {
      stageSnapshot();
      make();
      const r = wrap(["backup"]);
      expect(r.code).toBe(0);
      expect(peopleLine(r)).toBe("run: mode=backup people=invalid");
      expect(flagged(r)).toBe(false);
    });

    it("a file owned by someone else is invalid (the wrapper never trusts a non-root file)", () => {
      expect(fnBody(WRAPPER, "people_word")).toContain('find "$f" -maxdepth 0 -user "$owner"');
    });

    it("the extended regexes accept both stores and refuse a third name", () => {
      stageSnapshot({ files: { ...FILES, "data/guests.db": "SQLite format 3 guests", "data/newsletter.db": "SQLite format 3 newsletter" } });
      const r = wrap(["backup"]);
      expect(r.code).toBe(0);
      expect(tree(join(store(), NAME))).toEqual(expect.arrayContaining(["data/guests.db", "data/newsletter.db"]));
      stageSnapshot({ files: { ...FILES, "data/editions.db": "x" } });
      expect(wrap(["backup"]).code).toBe(3);
    });
  });

  it("still refuses a database name outside the fixed set (data/other.db) and a tampered chat.db", () => {
    stageSnapshot({ files: { ...FILES, "data/other.db": "x" } });
    expect(wrap(["backup"]).code).toBe(3);
    expect(storeNames()).toEqual([]);
    rmSync(stagingDir(), { recursive: true, force: true });
    const root = stageSnapshot({ files: { ...FILES, "data/chat.db": "chat" } });
    writeFileSync(join(root, "data", "chat.db"), "tampered after hashing");
    expect(wrap(["backup"]).code).toBe(3);
    expect(storeNames()).toEqual([]);
  });

  it("keeps the newest seven: eight existing snapshots plus the new one leave seven; other names stay untouched", () => {
    const old = Array.from({ length: 8 }, (_, i) => `ai-digest-2026110${i + 1}T023000Z`);
    for (const n of old) mkdirSync(join(store(), n));
    mkdirSync(join(store(), "notes"));
    writeFileSync(join(store(), "ai-digest-latest"), "x");
    stageSnapshot();
    const r = wrap(["backup"]);
    expect(r.code).toBe(0);
    expect(line(r, "run: mode=backup published=")).toBe(`run: mode=backup published=${NAME} kept=7`);
    expect(storeNames()).toEqual(["ai-digest-latest", ...old.slice(2), NAME, "notes"].sort());
    expect(existsSync(join(store(), old[0]))).toBe(false);
    expect(existsSync(join(store(), old[1]))).toBe(false);
  });

  it.each(["1", "2", "124"])("a step exit %s publishes nothing, writes no stamp and exits with the step's code", (code) => {
    stageSnapshot();
    writeFileSync(stampFile(), "42\n");
    const r = wrap(["backup"], { STUB_EXIT_backup: code });
    expect(r.code).toBe(code === "1" ? 1 : 2);
    expect(storeNames()).toEqual([]);
    expect(readFileSync(stampFile(), "utf8")).toBe("42\n");
    expect(r.out).not.toContain("published=");
  });

  const outside = () => {
    const f = join(appDir, "outside-file");
    writeFileSync(f, "outside\n");
    return f;
  };
  const refusals: [string, () => void][] = [
    ["a symlinked file in the snapshot", () => {
      const root = stageSnapshot();
      rmSync(join(root, "sources.yaml"));
      writeFileSync(join(appDir, "elsewhere"), "channels: []\n");
      symlinkSync(join(appDir, "elsewhere"), join(root, "sources.yaml"));
    }],
    ["a symlinked digest directory", () => {
      const root = stageSnapshot();
      rmSync(join(root, "digest"), { recursive: true });
      mkdirSync(join(appDir, "elsewhere-dir"));
      symlinkSync(join(appDir, "elsewhere-dir"), join(root, "digest"));
    }],
    ["a symlinked snapshot directory", () => {
      mkdirSync(join(appDir, "real-snap"), { recursive: true });
      mkdirSync(stagingDir(), { recursive: true });
      symlinkSync(join(appDir, "real-snap"), snap());
    }],
    ["two staged snapshots", () => {
      stageSnapshot();
      stageSnapshot({ name: "ai-digest-20261111T023000Z" });
    }],
    ["a snapshot name that does not match the pattern", () => {
      stageSnapshot({ name: "ai-digest-latest" });
    }],
    ["a checksum mismatch", () => {
      const root = stageSnapshot();
      writeFileSync(join(root, "data", "ai-digest.db"), "tampered after hashing");
    }],
    ["a FIFO in place of a file", () => {
      const root = stageSnapshot();
      rmSync(join(root, "digest", "2026-W45.md"));
      expect(spawnSync("mkfifo", [join(root, "digest", "2026-W45.md")]).status).toBe(0);
    }],
    ["a SHA256SUMS line naming an absolute path", () => {
      const f = outside();
      stageSnapshot({ sums: sumsOf(FILES) + `${sha("outside\n")}  ${f}\n` });
    }],
    ["a SHA256SUMS line with a .. path", () => {
      outside();
      stageSnapshot({ sums: sumsOf(FILES) + `${sha("outside\n")}  ../../outside-file\n` });
    }],
    ["a SHA256SUMS line naming a file outside the fixed set", () => {
      const files = { ...FILES, "extra.txt": "extra\n" };
      const root = stageSnapshot({ files });
      expect(readFileSync(join(root, "extra.txt"), "utf8")).toBe("extra\n");
    }],
    ["a staged file missing from SHA256SUMS", () => {
      stageSnapshot({ sums: sumsOf({ "data/ai-digest.db": FILES["data/ai-digest.db"], "sources.yaml": FILES["sources.yaml"], meta: FILES.meta }) });
    }],
    ["a SHA256SUMS line listing a file the snapshot lacks", () => {
      stageSnapshot({ sums: sumsOf(FILES) + `${sha("x")}  digest/2026-W46.md\n` });
    }],
    ["a file name with a newline that reads as two fixed names (impl-review)", () => {
      // `meta<LF>meta` lists as two `meta` lines; a SHA256SUMS naming `meta` twice would match the copied set.
      const files = { ...FILES, "meta\nmeta": "smuggled\n" };
      const root = stageSnapshot({ files, sums: sumsOf(FILES) + `${sha(FILES.meta)}  meta\n` + `${sha(FILES.meta)}  meta\n` });
      expect(readFileSync(join(root, "meta\nmeta"), "utf8")).toBe("smuggled\n");
    }],
    ["a malformed SHA256SUMS line", () => {
      stageSnapshot({ sums: sumsOf(FILES) + "not a checksum line\n" });
    }],
    ["no staged snapshot at all", () => {
      mkdirSync(stagingDir(), { recursive: true });
    }],
    ["a missing backups directory", () => {
      stageSnapshot();
      rmSync(store(), { recursive: true });
    }],
  ];
  it.each(refusals)("refuses %s: exit 3, nothing published, no stamp, no partial directory", (_label, arrange) => {
    arrange();
    const r = wrap(["backup"]);
    expect(r.code).toBe(3);
    expect(existsSync(stampFile())).toBe(false);
    expect(r.out).not.toContain("published=");
    if (existsSync(store())) expect(storeNames()).toEqual([]);
  });

  it("sweeps leftover backups/.partial.* directories in backup mode only", () => {
    mkdirSync(join(store(), ".partial.old"));
    writeFileSync(join(store(), ".partial.old", "f"), "x");
    mkdirSync(join(store(), ".partial.keep-for-daily"));
    wrap(["daily"]);
    wrap(["check"]);
    expect(storeNames()).toEqual([".partial.keep-for-daily", ".partial.old"]);
    stageSnapshot();
    expect(wrap(["backup"]).code).toBe(0);
    expect(storeNames()).toEqual([NAME]);
  });

  it("takes no argument; a busy lock exits 3 and runs no container", () => {
    expect(wrap(["backup", "x"]).code).toBe(2);
    stageSnapshot();
    const busy = wrap(["backup"], { STUB_FLOCK_EXIT: "1" });
    expect([busy.code, busy.steps]).toEqual([3, []]);
    expect(busy.out).toContain("run: mode=backup lock busy");
  });
});

describe("ai-digest-run run-active marker", () => {
  const marker = () => join(appDir, "root", "data", "run-active");
  const seen = () => join(dir, "marker-seen");
  const env = (extra: Record<string, string> = {}) => ({ STUB_MARKER_SRC: marker(), STUB_EPOCH: "1700000123", ...extra });
  beforeEach(() => rmSync(seen(), { force: true }));

  it.each(["daily", "friday", "check"])("%s: written after the lock with the mode and start epoch, gone after the run", (mode) => {
    const r = wrap([mode], env());
    expect(r.log).toContain("FLOCK");
    expect(readFileSync(seen(), "utf8")).toBe(`mode=${mode} started=1700000123\n`);
    expect(existsSync(marker())).toBe(false);
  });

  it("backup: written after the lock, gone after a successful publish", () => {
    mkdirSync(join(appDir, "backups"), { recursive: true });
    const r = wrap(["backup"], env());
    expect(r.out).toContain("run: mode=backup");
    expect(readFileSync(seen(), "utf8")).toBe("mode=backup started=1700000123\n");
    expect(existsSync(marker())).toBe(false);
  });

  it("is mode 644", () => {
    wrap(["daily"], env());
    expect(readFileSync(join(dir, "marker-mode"), "utf8").trim()).toBe("644");
  });

  it("a die after the lock (missing backups directory) removes the marker", () => {
    const r = wrap(["backup"], env());
    expect(r.code).toBe(3);
    expect(r.out).toContain("missing");
    expect(existsSync(marker())).toBe(false);
  });

  it("a wrapper error after the lock (failing mktemp) removes the marker", () => {
    const r = wrap(["daily"], env({ STUB_MKTEMP_FAIL: "1" }));
    expect(r.code).toBe(3);
    expect(existsSync(marker())).toBe(false);
  });

  it("a lock-busy exit leaves the marker of the run holding the lock in place", () => {
    writeFileSync(marker(), "mode=daily started=1699999000\n");
    for (const mode of ["daily", "check", "backup"]) {
      const r = wrap([mode], env({ STUB_FLOCK_EXIT: "1" }));
      expect(r.code, mode).toBe(3);
      expect(r.out).toContain("lock busy");
      expect(readFileSync(marker(), "utf8"), mode).toBe("mode=daily started=1699999000\n");
    }
  });

  it("portal, portal-stopped and alert write no marker", () => {
    writeFileSync(join(appDir, "portal.env"), "PORTAL_PUBLIC_URL=https://portal.example.invalid\n");
    for (const args of [["portal"], ["portal-stopped"], ["alert", "ai-digest-daily.service"]]) {
      wrap(args, env());
      expect(existsSync(seen()), args.join(" ")).toBe(false);
      expect(existsSync(marker()), args.join(" ")).toBe(false);
    }
  });

  it("a missing root/data skips the marker and never fails the run", () => {
    rmSync(join(appDir, "root", "data"), { recursive: true });
    const r = wrap(["daily"], env());
    expect(r.code).toBe(0);
    expect(existsSync(seen())).toBe(false);
  });
});

describe("ai-digest-run portal", () => {
  beforeEach(() => writeFileSync(join(appDir, "portal.env"), "PORTAL_PUBLIC_URL=https://portal.example.invalid\n"));
  const smokeFlags = () => {
    const sh = readFileSync(resolve("scripts/image-smoke.sh"), "utf8");
    const m = /^portal_flags=\(([\s\S]*?)\)$/m.exec(sh);
    expect(m, "portal_flags in image-smoke.sh").not.toBeNull();
    return (m as RegExpExecArray)[1].split(/\s+/).filter(Boolean);
  };
  const portalRun = (r: ReturnType<typeof wrap>) => {
    const line = r.runs.find((l) => l.includes("--name ai-digest-portal"));
    expect(line, "docker run for the portal").toBeDefined();
    return line as string;
  };

  it("removes a stale container, then runs the portal image under PORTAL_FLAGS, loopback publish and health flags", () => {
    const r = wrap(["portal"]);
    expect(r.code).toBe(0);
    expect(r.log).toContain("DOCKER rm -f ai-digest-portal");
    const line = portalRun(r);
    expect(line).toContain("-p 127.0.0.1:3100:3000");
    expect(line).toContain("--health-cmd");
    expect(line).toContain("--health-start-interval 2s");
    expect(line).toMatch(new RegExp(`${IMAGE}:${SHA} server\\.js$`));
    // the flag set the image smoke proves is the set production runs (the comma values are single words)
    expect(line).toContain(smokeFlags().join(" "));
  });

  it("runs without --rm (the stopped container keeps its state for ExecStopPost) and prints the start line before the run", () => {
    const r = wrap(["portal"]);
    const line = portalRun(r);
    expect(line).not.toMatch(/ --rm( |$)/);
    expect(line).toContain("run --name ai-digest-portal");
    expect(r.out).toContain(`portal: start tag=${SHA} manual=absent\n`);
  });

  describe("manual spool mount", () => {
    const makeSpool = () => {
      mkdirSync(join(appDir, "manual", "requests"), { recursive: true });
      mkdirSync(join(appDir, "manual", "state"), { recursive: true });
    };

    it("mounts the spool (state read-only, requests writable) only for a real manual/ owned by root", () => {
      makeSpool();
      const r = wrap(["portal"]);
      expect(r.code).toBe(0);
      const line = portalRun(r);
      expect(line).toContain(`-v ${appDir}/manual:/srv/manual:ro -v ${appDir}/manual/requests:/srv/manual/requests`);
      expect(line).toContain("-e AI_DIGEST_MANUAL_DIR=/srv/manual");
      expect(r.out).toContain(`portal: start tag=${SHA} manual=mounted\n`);
    });

    it("no manual/ means no mount, the flag stays and the start line says absent", () => {
      const r = wrap(["portal"]);
      const line = portalRun(r);
      expect(line).not.toContain("/srv/manual:");
      expect(line).not.toContain("/srv/manual/requests");
      expect(line).toContain("-e AI_DIGEST_MANUAL_DIR=/srv/manual");
      expect(r.out).toContain(`portal: start tag=${SHA} manual=absent\n`);
    });

    it("a manual/ without requests/ is not mounted", () => {
      mkdirSync(join(appDir, "manual"), { recursive: true });
      const r = wrap(["portal"]);
      expect(portalRun(r)).not.toContain("/srv/manual:");
      expect(r.out).toContain("manual=absent");
    });

    it("a symlinked manual/ exits 3 before any docker run, like portal-state", () => {
      const target = mkdtempSync(join(dir, "manual-target-"));
      symlinkSync(target, join(appDir, "manual"));
      const r = wrap(["portal"]);
      expect(r.code).toBe(3);
      expect(r.runs.filter((l) => l.includes("--name ai-digest-portal"))).toEqual([]);
    });
  });

  it("the health command writes a health-kill line to the container's stderr (/proc/1/fd/2) before the SIGKILL, and the smoke carries the same bytes", () => {
    const wrapper = readFileSync(resolve("deploy/systemd/ai-digest-run.sh"), "utf8");
    const js = /health_js='([^']*)'/.exec(wrapper)?.[1] ?? "";
    expect(js).toContain('fs.writeFileSync("/proc/1/fd/2","portal: health-kill pid="+d+" failures="+n+"\\n")');
    expect(js.indexOf("/proc/1/fd/2")).toBeLessThan(js.indexOf("SIGKILL"));
  });

  it("PORTAL_FLAGS, the health command and the health flags equal the image smoke's exactly (impl-review)", () => {
    const wrapper = readFileSync(resolve("deploy/systemd/ai-digest-run.sh"), "utf8");
    const smoke = readFileSync(resolve("scripts/image-smoke.sh"), "utf8");
    const m = /^PORTAL_FLAGS=\(([\s\S]*?)\)$/m.exec(wrapper);
    expect(m, "PORTAL_FLAGS in ai-digest-run.sh").not.toBeNull();
    expect((m as RegExpExecArray)[1].split(/\s+/).filter(Boolean)).toEqual(smokeFlags());
    const js = (src: string) => /health_js='([^']*)'/.exec(src)?.[1];
    expect(js(wrapper)).toBeDefined();
    expect(js(wrapper)).toBe(js(smoke));
    const healthFlags = (src: string) =>
      /(--health-interval \S+ --health-start-period \S+ --health-start-interval \S+)\s*\\?\s*(--health-timeout \S+ --health-retries \S+)/
        .exec(src)
        ?.slice(1)
        .join(" ");
    expect(healthFlags(wrapper)).toBeDefined();
    expect(healthFlags(wrapper)).toBe(healthFlags(smoke));
  });

  it("gives the portal the Claude home (tmpfs for the bundled CLI), its config dir, the engine's traffic switch and 1g of memory", () => {
    const line = portalRun(wrap(["portal"]));
    expect(line).toContain("--tmpfs /home/node:rw,nosuid,nodev,size=64m,uid=1000,gid=1000");
    expect(line).toContain("-e CLAUDE_CONFIG_DIR=/home/node/.claude");
    expect(line).toContain("-e CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1");
    expect(line).toContain("--memory 1g");
    expect(line).not.toContain("--memory 512m");
    // `/tmp` stays without `exec` (the new smoke check proves the CLI does not need it) and no secret name is a flag
    expect(line).toContain("--tmpfs /tmp:rw,nosuid,nodev,size=64m ");
    expect(line).not.toMatch(/CLAUDE_CODE_OAUTH_TOKEN|ANTHROPIC_API_KEY|AI_DIGEST_CHAT_FAKE|AI_DIGEST_E2E_DIR|AI_DIGEST_E2E_CRASH/);
  });

  it("the image smoke checks that the portal starts the bundled Claude CLI under the server flags", () => {
    const smoke = readFileSync(resolve("scripts/image-smoke.sh"), "utf8");
    expect(smoke).toContain("PASS: portal starts the bundled Claude CLI under the server flags".replace("PASS: ", ""));
    expect(smoke).toMatch(/resolveClaudeExecutable/);
  });

  it("runs the portal under --init in the wrapper and in the smoke, and the health command kills a hung server itself", () => {
    const wrapper = readFileSync(resolve("deploy/systemd/ai-digest-run.sh"), "utf8");
    expect(portalRun(wrap(["portal"]))).toContain("--init");
    expect(smokeFlags()).toContain("--init");
    const js = /health_js='([^']*)'/.exec(wrapper)?.[1] ?? "";
    expect(js).toContain("AbortSignal.timeout(4000)");
    expect(js).toContain("/tmp/");
    expect(js).toMatch(/>=\s*3/);
    expect(js).toContain("SIGKILL");
  });

  it("finds the server as the only child of PID 1, never by cmdline, in the health command and in the smoke's SIGSTOP", () => {
    // Natively Next.js rewrites the server's cmdline through process.title, under Rosetta it stays `node ... server.js`:
    // the lookup reads only the ppid in /proc/<pid>/stat (after the LAST `)`: the comm may hold spaces and parens).
    const wrapper = readFileSync(resolve("deploy/systemd/ai-digest-run.sh"), "utf8");
    const smoke = readFileSync(resolve("scripts/image-smoke.sh"), "utf8");
    const health = /health_js='([^']*)'/.exec(wrapper)?.[1] ?? "";
    const stop = /stop_js='([^']*)'/.exec(smoke)?.[1] ?? "";
    for (const js of [health, stop]) {
      expect(js).toContain('lastIndexOf(")")');
      expect(js).toContain('d!=="1"');
      expect(js).not.toContain("cmdline");
      expect(js).not.toContain("/comm");
      expect(js).not.toContain("/exe");
    }
  });

  describe("the lookup run against fixture /proc trees", () => {
    type Proc = { pid: string; comm: string; ppid: number; cmdline?: string };
    const NATIVE_CMD = "next-server (v\0";
    const ROSETTA_CMD = "node\0--no-opt\0-r\0/proc/.reset\0server.js\0";
    const init: Proc = { pid: "1", comm: "docker-init", ppid: 0, cmdline: "/sbin/docker-init\0--\0node\0server.js\0" };
    const native: Proc[] = [
      init,
      { pid: "7", comm: "next-server (v", ppid: 1, cmdline: NATIVE_CMD },
      { pid: "19", comm: "sh", ppid: 0, cmdline: "/bin/sh\0-c\0node\0" },
      { pid: "25", comm: "node", ppid: 19, cmdline: "node\0-e\0x\0" },
    ];
    const rosetta: Proc[] = [
      init,
      { pid: "7", comm: "next-server (v1", ppid: 1, cmdline: ROSETTA_CMD },
      { pid: "19", comm: "sh", ppid: 0 },
      { pid: "25", comm: "node", ppid: 19 },
    ];
    // `docker exec` enters with ppid 0 and no shell
    const dockerExec: Proc[] = [native[0], native[1], { pid: "25", comm: "node", ppid: 0 }];
    // the comm `x) S 1 ` makes a first-`)` parse read ppid 1; its real ppid is 19
    const hostileProc: Proc = { pid: "30", comm: "x) S 1 ", ppid: 19 };
    const hostile: Proc[] = [...native, hostileProc];
    const noChild: Proc[] = [init, native[2], native[3]];
    const two: Proc[] = [...native, { pid: "8", comm: "node", ppid: 1 }];

    const healthJs = () => /health_js='([^']*)'/.exec(readFileSync(resolve("deploy/systemd/ai-digest-run.sh"), "utf8"))?.[1] ?? "";
    const stopJs = () => /stop_js='([^']*)'/.exec(readFileSync(resolve("scripts/image-smoke.sh"), "utf8"))?.[1] ?? "";

    // The leaf names never contain `proc` or `hc`: on Linux tmpdir() is /tmp, and the substituted text must not hold
    // `/proc` or `/tmp/hc` by accident.
    let fx: string;
    const made: string[] = [];
    beforeEach(() => {
      fx = mkdtempSync(join(tmpdir(), "lookupfx-"));
      made.push(fx);
    });
    // only the dirs this suite created (portal-proc-lookup follow-up #1): a parallel run's dirs stay
    afterAll(() => {
      for (const d of made) rmSync(d, { recursive: true, force: true });
    });

    const build = (run: string, procs: Proc[]) => {
      const root = join(fx, run, "tree");
      mkdirSync(root, { recursive: true });
      for (const p of procs) {
        mkdirSync(join(root, p.pid));
        writeFileSync(join(root, p.pid, "stat"), `${p.pid} (${p.comm}) S ${p.ppid} 1 1 0 -1 4194560\n`);
        writeFileSync(join(root, p.pid, "cmdline"), p.cmdline ?? "");
      }
      // the reader's own entry and a plain file, as in a real /proc
      mkdirSync(join(root, "self"));
      writeFileSync(join(root, "self", "stat"), "25 (node) R 19 1 1 0 -1 4194560\n");
      writeFileSync(join(root, "cpuinfo"), "processor : 0\n");
      return root;
    };
    // Runs the real bytes with the fixture tree for /proc and a temp counter for /tmp/hc; never the real /proc.
    let runs = 0;
    const exec = (js: string, procs: Proc[], counter?: string) => {
      const run = `r${runs++}`;
      const root = build(run, procs);
      const ctr = join(fx, run, "ctr");
      if (counter !== undefined) writeFileSync(ctr, counter);
      const body = js.replaceAll("/proc", root).replaceAll("/tmp/hc", ctr);
      expect(body).not.toContain("/proc");
      expect(body).not.toContain("/tmp/hc");
      // recorder printed on exit with writeSync: stdout to a pipe is asynchronous on macOS
      const pre =
        'const __k=[];process.kill=(p,s)=>{__k.push([p,s]);return true};globalThis.fetch=()=>Promise.reject(new Error("x"));' +
        'process.on("exit",()=>require("fs").writeSync(1,"\\nSIGNALS="+JSON.stringify(__k)+"\\n"));';
      const r = spawnSync(process.execPath, ["-e", pre + body], { encoding: "utf8" });
      const sig = /SIGNALS=(.*)/.exec(r.stdout)?.[1];
      return {
        code: r.status,
        out: r.stdout,
        signals: sig ? (JSON.parse(sig) as unknown[]) : null,
        counter: existsSync(ctr) ? readFileSync(ctr, "utf8") : null,
      };
    };

    it.each([
      ["native", native],
      ["Rosetta", rosetta],
      ["docker exec", dockerExec],
      ["a hostile comm", hostile],
    ])("health: the third failure SIGKILLs only the child of PID 1 (%s)", (_n, tree) => {
      const r = exec(healthJs(), tree, "2");
      expect(r.signals).toEqual([[7, "SIGKILL"]]);
      expect(r.code).toBe(1);
    });

    it("health: no counter means no signal and no counter written; a first failure only counts", () => {
      const a = exec(healthJs(), native);
      expect([a.signals, a.counter, a.code]).toEqual([[], null, 1]);
      const b = exec(healthJs(), native, "0");
      expect([b.signals, b.counter, b.code]).toEqual([[], "1", 1]);
    });

    it.each([
      ["native", native],
      ["Rosetta", rosetta],
    ])("stop: SIGSTOPs the one child of PID 1 (%s)", (_n, tree) => {
      const r = exec(stopJs(), tree);
      expect(r.signals).toEqual([[7, "SIGSTOP"]]);
      expect(r.out).toContain("stopped pid=7");
      expect(r.code).toBe(0);
    });

    it.each([
      ["no child of PID 1", noChild, "matched=\n"],
      ["two children of PID 1", two, "matched=7,8\n"],
      ["no child but a hostile comm", [...noChild, hostileProc], "matched=\n"],
    ])("stop: signals nothing and exits 1 with %s", (_n, tree, line) => {
      const r = exec(stopJs(), tree);
      expect(r.signals).toEqual([]);
      expect(r.out).toContain(line);
      expect(r.code).toBe(1);
    });
  });

  it("mounts its state dir, the engine root read-only and root/data read-write, in that order; reads only portal.env", () => {
    const r = wrap(["portal"]);
    const line = portalRun(r);
    expect(r.code).toBe(0);
    expect(line).toContain(`--env-file ${appDir}/portal.env`);
    expect(line).toContain(`-v ${appDir}/portal-state:/srv/ai-digest/data/portal`);
    expect(line.match(/ -v /g)).toHaveLength(3);
    const mounts = [...line.matchAll(/ -v (\S+)/g)].map((m) => m[1]);
    expect(mounts).toEqual([
      `${appDir}/portal-state:/srv/ai-digest/data/portal`,
      `${appDir}/root:/srv/engine:ro`,
      `${appDir}/root/data:/srv/engine/data`,
    ]);
    expect(line).toContain("-e AI_DIGEST_ENGINE_ROOT=/srv/engine");
    expect(line.match(/--env-file/g)).toHaveLength(1);
    expect(line).not.toContain("secrets.env");
    expect(line).not.toContain(`${appDir}/deploy.env`);
    expect(line).not.toContain(`${appDir}:`);
    expect(line).not.toContain("transcript-proxy");
    expect(line).not.toContain("--network host");
    expect(line).not.toContain("CLAUDE_CODE_OAUTH_TOKEN");
    expect(r.log).not.toContain("FLOCK");
    expect(r.envfiles).toEqual(["server.js portal.env"]);
  });

  it("a missing portal.env: exit 3, no portal container, the message names portal.env", () => {
    rmSync(join(appDir, "portal.env"));
    const r = wrap(["portal"]);
    expect([r.code, r.runs]).toEqual([3, []]);
    expect(r.out).toContain("portal.env");
  });

  it("a symlinked state dir is refused: exit 3, no portal container", () => {
    rmSync(join(appDir, "portal-state"), { recursive: true, force: true });
    const target = mkdtempSync(join(dir, "elsewhere-"));
    symlinkSync(target, join(appDir, "portal-state"));
    const r = wrap(["portal"]);
    expect([r.code, r.runs]).toEqual([3, []]);
    expect(r.out).toContain("symlink");
    rmSync(join(appDir, "portal-state"), { force: true });
  });

  it("a missing or symlinked root/data is refused: exit 3, no portal container, the message names it", () => {
    rmSync(join(appDir, "root", "data"), { recursive: true, force: true });
    const missing = wrap(["portal"]);
    expect([missing.code, missing.runs]).toEqual([3, []]);
    expect(missing.out).toContain("root/data");
    const target = mkdtempSync(join(dir, "elsewhere-"));
    symlinkSync(target, join(appDir, "root", "data"));
    const linked = wrap(["portal"]);
    expect([linked.code, linked.runs]).toEqual([3, []]);
    expect(linked.out).toContain("root/data");
    rmSync(join(appDir, "root", "data"), { force: true });
  });

  it("creates the state dir with mode 0700 when absent", () => {
    rmSync(join(appDir, "portal-state"), { recursive: true, force: true });
    expect(wrap(["portal"]).code).toBe(0);
    expect(statSync(join(appDir, "portal-state")).mode & 0o777).toBe(0o700);
  });

  it("an invalid or missing APP_TAG or an absent image: exit 3, no portal container", () => {
    writeFileSync(join(appDir, "deploy.env"), "APP_TAG=abc\n");
    const a = wrap(["portal"]);
    expect([a.code, a.runs]).toEqual([3, []]);
    rmSync(join(appDir, "deploy.env"));
    expect(wrap(["portal"]).code).toBe(3);
    writeFileSync(join(appDir, "deploy.env"), `APP_TAG=${SHA}\n`);
    const i = wrap(["portal"], { STUB_IMAGE_MISSING: "1" });
    expect([i.code, i.runs]).toEqual([3, []]);
  });

  it("takes no argument", () => {
    const r = wrap(["portal", "x"]);
    expect(r.code).toBe(2);
    expect(r.log).not.toContain("DOCKER");
  });
});

describe("ai-digest-run portal-stopped (ExecStopPost: read why the container stopped, then remove it)", () => {
  const stopped = (env: Record<string, string> = {}) => wrap(["portal-stopped"], env);

  it("prints the fixed line from ONE inspect, then removes the container", () => {
    const r = stopped({ STUB_STOPPED_STATE: "exited 137 true 3", SERVICE_RESULT: "exit-code" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("portal: stopped exit=137 oom=true health_streak=3 result=exit-code\n");
    expect(r.log.match(/DOCKER inspect/g)).toHaveLength(1);
    expect(r.log).toContain("DOCKER inspect -f {{.State.Status}} {{.State.ExitCode}} {{.State.OOMKilled}} {{.State.Health.FailingStreak}} ai-digest-portal");
    expect(r.log.indexOf("DOCKER inspect")).toBeLessThan(r.log.indexOf("DOCKER rm -f ai-digest-portal"));
    // bounded inside TimeoutStopSec=20: 5 s + 10 s
    expect(r.log).toContain("TIMEOUT 5 docker inspect -f");
    expect(r.log).toContain("TIMEOUT 10 docker rm -f ai-digest-portal");
  });

  it("a container still running (the docker client was killed, not the container): exit=running", () => {
    const r = stopped({ STUB_STOPPED_STATE: "running 0 false 0", SERVICE_RESULT: "success" });
    expect(r.out).toContain("portal: stopped exit=running oom=false health_streak=0 result=success\n");
    expect(r.log).toContain("DOCKER rm -f ai-digest-portal");
  });

  it("an absent or failing container: everything unknown, still exit 0, rm still tried", () => {
    const r = stopped({ STUB_NO_CONTAINER: "1" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("portal: stopped exit=unknown oom=unknown health_streak=unknown result=unknown\n");
    expect(r.log).toContain("DOCKER rm -f ai-digest-portal");
  });

  it("junk in the inspect answer or in SERVICE_RESULT never reaches the line", () => {
    const r = stopped({ STUB_STOPPED_STATE: "exited 13x7 maybe -", SERVICE_RESULT: "ex it;rm" });
    expect(r.out).toContain("portal: stopped exit=unknown oom=unknown health_streak=unknown result=unknown\n");
  });

  it("takes no argument and needs no portal.env, secrets or lock", () => {
    const r = wrap(["portal-stopped", "x"]);
    expect(r.code).toBe(2);
    expect(r.log).not.toContain("DOCKER");
    const ok = stopped();
    expect(ok.log).not.toContain("FLOCK");
    expect(ok.envfiles).toEqual([]);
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

  it("read_tag, read_proxy_file and people_word are byte-identical to the copies in ad-ops-root", () => {
    for (const name of ["read_tag", "read_proxy_file", "people_word"]) {
      expect(fnBody(WRAPPER, name)).toBe(fnBody(OPS_ROOT, name));
    }
  });
});

describe("ai-digest-run: the run record (record-run, after the decision and the stamp)", () => {
  const NOW = 1700000000;
  const base = { STUB_EPOCH: String(NOW) };
  const REC_NAME = "ai-digest-run-record-daily";
  /** argv after the image: `record-run --mode ...` split by spaces (no value holds one). */
  const argv = (r: ReturnType<typeof wrap>) => {
    expect(r.record, "record container").toBeDefined();
    return (r.record as string).split(`${IMAGE}:${SHA} `)[1].split(" ");
  };
  const flagValues = (a: string[], flag: string) => a.flatMap((x, i) => (x === flag ? [a[i + 1]] : []));
  const outLines = (r: ReturnType<typeof wrap>) => r.out.split("\n").filter(Boolean);
  const freshDaily = () => {
    const f = join(appDir, "last-daily-ok");
    writeFileSync(f, `${NOW - 3600}\n`);
    chmodSync(f, 0o600);
  };

  it("daily: one record container after the alert line and the stamp, argv carries mode, times, exit, alert, tag and a step per step", () => {
    const r = wrap(["daily"], base);
    expect(r.code).toBe(0);
    const a = argv(r);
    expect(a.slice(0, 1)).toEqual(["record-run"]);
    expect(flagValues(a, "--mode")).toEqual(["daily"]);
    expect(flagValues(a, "--started")).toEqual([String(NOW)]);
    expect(flagValues(a, "--ended")).toEqual([String(NOW)]);
    expect(flagValues(a, "--exit")).toEqual(["0"]);
    expect(flagValues(a, "--alert")).toEqual(["no"]);
    expect(flagValues(a, "--tag")).toEqual([SHA]);
    expect(flagValues(a, "--reasons")).toEqual([]);
    expect(flagValues(a, "--step").map((x) => x.replace(/:\d+$/, ""))).toEqual([
      "check-mail:0",
      "fetch:0",
      "transcripts:0",
      "summarise:0",
      "newsletter-prune:0",
      "demo-prune:0",
    ]);
    // order: the last step, then the stamp exists when the record container starts, then the lines
    expect(r.log).toContain("RECORD stamp=present");
    expect(r.log.indexOf("STEP summarise")).toBeLessThan(r.log.indexOf("STEP record-run"));
    const lines = outLines(r);
    expect(lines.slice(-3)).toEqual(["run: mode=daily alert=no", "run: mode=daily record=ok", "run: mode=daily exit=0"]);
  });

  it("the record container is hardened like a step: no env-file, no proxy, the root mount, bounded rm before and run", () => {
    writeProxy(PROXY);
    const r = wrap(["daily"], base);
    const l = r.record as string;
    for (const flag of [
      `--rm --name ${REC_NAME} --pull never --read-only`,
      "--cap-drop ALL --security-opt no-new-privileges --memory 2g --pids-limit 512",
      `-v ${appDir}/root:/srv/ai-digest`,
    ]) {
      expect(l, flag).toContain(flag);
    }
    expect(l).not.toContain("--env-file");
    expect(l).not.toContain("secrets.env");
    expect(l).not.toContain("pxsecret99");
    expect(r.log).toContain(`TIMEOUT 2 docker rm -f ${REC_NAME}`);
    expect(r.log).toContain("TIMEOUT --kill-after=3 12 docker run");
    expect(r.log.indexOf(`TIMEOUT 2 docker rm -f ${REC_NAME}`)).toBeLessThan(r.log.indexOf("STEP record-run"));
    expect(r.log).not.toContain(`TIMEOUT 3 docker rm -f ${REC_NAME}`);
  });

  it("daily with an alert: --alert yes, the reasons, a skipped step as name:0:0:skipped, and the run's exit", () => {
    writeProxy("not a proxy");
    const r = wrap(["daily"], { ...base, STUB_EXIT_fetch: "2" });
    expect(r.code).toBe(3);
    const a = argv(r);
    expect(flagValues(a, "--alert")).toEqual(["yes"]);
    expect(flagValues(a, "--exit")).toEqual(["3"]);
    expect(flagValues(a, "--reasons")).toEqual(["fetch-exit2,transcripts-skipped"]);
    expect(flagValues(a, "--step")).toContain("transcripts:0:0:skipped");
    expect(flagValues(a, "--step").map((x) => x.replace(/^(fetch:2):\d+$/, "$1:N"))).toContain("fetch:2:N");
    expect(r.log).toContain("RECORD stamp=absent");
  });

  it("friday records build-digest and send, and a skipped send as send:0:0:skipped; no --alert", () => {
    const ok = argv(wrap(["friday"], base));
    expect(flagValues(ok, "--mode")).toEqual(["friday"]);
    expect(flagValues(ok, "--alert")).toEqual([]);
    expect(flagValues(ok, "--step").map((x) => x.split(":")[0])).toEqual(["build-digest", "send"]);
    const skipped = argv(wrap(["friday"], { ...base, STUB_EXIT_build_digest: "2" }));
    expect(flagValues(skipped, "--exit")).toEqual(["2"]);
    expect(flagValues(skipped, "--step")).toContain("send:0:0:skipped");
  });

  it("check and backup record too; backup after its publish and stamp", () => {
    freshDaily();
    const c = wrap(["check"], base);
    expect(flagValues(argv(c), "--mode")).toEqual(["check"]);
    expect(flagValues(argv(c), "--step").map((x) => x.split(":")[0])).toEqual(["newsletter-check", "check-sent"]);
    expect(outLines(c).slice(-2)).toEqual(["run: mode=check record=ok", "run: mode=check exit=0"]);
    mkdirSync(join(appDir, "backups"), { recursive: true });
    const b = wrap(["backup"], base);
    // no staged snapshot: the publish refuses, a wrapper failure recorded as exit 3
    expect(b.code).toBe(3);
    expect(flagValues(argv(b), "--mode")).toEqual(["backup"]);
    expect(flagValues(argv(b), "--exit")).toEqual(["3"]);
    expect(flagValues(argv(b), "--reasons")).toEqual(["wrapper"]);
  });

  it("a wrapper die after the start line records exit 3 with reason wrapper, before the die line", () => {
    const r = wrap(["daily"], { ...base, STUB_MKTEMP_FAIL: "1" });
    expect(r.code).toBe(3);
    const a = argv(r);
    expect(flagValues(a, "--exit")).toEqual(["3"]);
    expect(flagValues(a, "--reasons")).toEqual(["wrapper"]);
    const lines = outLines(r);
    expect(lines.slice(-2)).toEqual(["run: mode=daily record=ok", "run: mode=daily capture file failed"]);
  });

  it.each([["daily"], ["friday"], ["check"], ["backup"]])("%s: a busy lock is recorded as exit 3 with reasons lock-busy,wrapper, before the die line", (mode) => {
    const r = wrap([mode], { ...base, STUB_FLOCK_EXIT: "1" });
    expect(r.code).toBe(3);
    expect(r.steps).toEqual([]);
    const a = argv(r);
    expect(flagValues(a, "--mode")).toEqual([mode]);
    expect(flagValues(a, "--exit")).toEqual(["3"]);
    expect(flagValues(a, "--reasons")).toEqual(["lock-busy,wrapper"]);
    expect(outLines(r).slice(-2)).toEqual([`run: mode=${mode} record=ok`, `run: mode=${mode} lock busy`]);
  });

  it("an unplanned wrapper error (exit trap) records once with reason wrapper, before the error line", () => {
    const r = wrap(["daily"], { ...base, STUB_FIND_FAIL: "1" });
    expect(r.code).toBe(3);
    expect(r.log.split("\n").filter((l) => l.startsWith("DOCKER run ") && l.includes(` --name ${REC_NAME} `))).toHaveLength(1);
    expect(flagValues(argv(r), "--reasons")).toEqual(["wrapper"]);
    expect(outLines(r).slice(-2)).toEqual(["run: mode=daily record=ok", "run: mode=daily wrapper error (exit 1)"]);
  });

  describe("a failed record is named and leaves a stamp the check alarms on", () => {
    const stampPath = () => join(appDir, "last-record-failed");
    it.each([
      ["SQLITE_BUSY", "record-run: failed | SQLITE_BUSY\n", "SQLITE_BUSY"],
      ["free text", "record-run: failed | disk is full of secret sk-abc\n", "other"],
      ["no output", "", "other"],
    ])("%s: cause word is validated, the stamp is written, no container text is printed", (_n, out, cause) => {
      const r = wrap(["daily"], { ...base, STUB_EXIT_record_run: "2", STUB_OUT_record_run: out });
      expect(r.out).toContain(`run: mode=daily record=failed record_exit=2 cause=${cause}`);
      expect(r.out).not.toContain("secret");
      expect(r.out).not.toContain("sk-abc");
      expect(readFileSync(stampPath(), "utf8")).toBe(`${NOW}\n`);
    });

    it("the next check alarms record-failed while the stamp is under 7 days old, and not after", () => {
      freshDaily();
      writeFileSync(stampPath(), `${NOW - 2 * 86400}\n`);
      const c = wrap(["check"], base);
      expect(c.code).toBe(1);
      expect(c.out).toContain("run: mode=check record=failed-recent");
      expect(flagValues(argv(c), "--reasons")).toEqual(["record-failed"]);
      writeFileSync(stampPath(), `${NOW - 8 * 86400}\n`);
      const old = wrap(["check"], base);
      expect(old.code).toBe(0);
      expect(old.out).not.toContain("record=failed-recent");
    });

    it("a later record=ok removes the stamp", () => {
      writeFileSync(stampPath(), `${NOW - 3600}\n`);
      const r = wrap(["daily"], base);
      expect(r.out).toContain("run: mode=daily record=ok");
      expect(existsSync(stampPath())).toBe(false);
    });
  });

  it("no record for a weekday miss, the portal, portal-stopped, alert, a die before the lock or an old usage error", () => {
    const cases: [string[], Record<string, string>][] = [
      [["friday"], { STUB_WEEKDAY: "1" }],
      [["daily"], { STUB_IMAGE_MISSING: "1" }],
    ];
    for (const [args, env] of cases) {
      const r = wrap(args, { ...base, ...env });
      expect([args, r.record]).toEqual([args, undefined]);
    }
    writeFileSync(join(appDir, "portal.env"), "X=1\n");
    for (const args of [["portal"], ["portal-stopped"], ["alert", "ai-digest-daily.service"]]) {
      const r = wrap(args, base);
      expect([args, r.log.includes("record-run")]).toEqual([args, false]);
    }
  });

  describe("a failing record never changes the run (starting from a clean daily: exit 0, alert=no, stamp written)", () => {
    const stamp = () => readFileSync(join(appDir, "last-daily-ok"), "utf8");

    it.each([
      ["the record container exits 2", { STUB_EXIT_record_run: "2" }, "2"],
      ["an older image answers Unknown command", { STUB_EXIT_record_run: "2", STUB_OUT_record_run: "Unknown command: record-run." }, "2"],
      ["the record container is killed by its bound (124)", { STUB_EXIT_record_run: "124" }, "124"],
      ["the record container is killed by its bound (137)", { STUB_EXIT_record_run: "137" }, "137"],
    ])("%s: record=failed, same exit, alert line, stamp and no db-write reason", (_n, env, rc) => {
      const clean = wrap(["daily"], base);
      const cleanStamp = stamp();
      rmSync(join(appDir, "last-daily-ok"));
      const r = wrap(["daily"], { ...base, ...env });
      expect(r.code).toBe(clean.code);
      expect(r.code).toBe(0);
      const lines = outLines(r);
      expect(lines.slice(-3)).toEqual(["run: mode=daily alert=no", `run: mode=daily record=failed record_exit=${rc} cause=other`, "run: mode=daily exit=0"]);
      expect(stamp()).toBe(cleanStamp);
      expect(r.out).not.toContain("db-write");
      expect(r.out).not.toContain("alert=yes");
      // the record's own output (even a failure text) is never printed
      expect(r.out).not.toContain("Unknown command");
      if (rc === "124" || rc === "137") {
        expect(r.log).toContain(`TIMEOUT 3 docker rm -f ${REC_NAME}`);
        expect(r.log.indexOf("STEP record-run")).toBeLessThan(r.log.lastIndexOf(`TIMEOUT 3 docker rm -f ${REC_NAME}`));
      } else {
        expect(r.log).not.toContain(`TIMEOUT 3 docker rm -f ${REC_NAME}`);
      }
    });

    it("a failing record in friday and check keeps their exits", () => {
      freshDaily();
      const f = wrap(["friday"], { ...base, STUB_EXIT_build_digest: "1", STUB_EXIT_record_run: "2" });
      expect(f.code).toBe(1);
      expect(outLines(f).slice(-2)).toEqual(["run: mode=friday record=failed record_exit=2 cause=other", "run: mode=friday exit=1"]);
      // the failed friday record left its stamp, which the next check rightly alarms on; this check starts clean
      rmSync(join(appDir, "last-record-failed"));
      const c = wrap(["check"], { ...base, STUB_EXIT_record_run: "2" });
      expect(c.code).toBe(0);
    });
  });

  describe("check records why it is not healthy, without changing its exit", () => {
    const put = (path: string, age: number) => {
      mkdirSync(join(path, ".."), { recursive: true });
      writeFileSync(path, `${NOW - age * 3600}\n`);
      chmodSync(path, 0o600);
    };
    const reasons = (r: ReturnType<typeof wrap>) => flagValues(argv(r), "--reasons");

    it("healthy: no --reasons", () => {
      freshDaily();
      expect(reasons(wrap(["check"], base))).toEqual([]);
    });

    it("disabled timers and a stale stamp", () => {
      put(join(appDir, "last-daily-ok"), 60);
      const r = wrap(["check"], { ...base, STUB_ENABLED: "disabled", STUB_ACTIVE: "inactive" });
      expect(r.code).toBe(1);
      expect(reasons(r)).toEqual(["daily-timer,friday-timer,daily-stamp"]);
    });

    it("a missing daily stamp", () => {
      expect(reasons(wrap(["check"], base))).toEqual(["daily-stamp"]);
    });

    it("an enabled backup timer that is inactive, with no backup and pull stamps", () => {
      freshDaily();
      const r = wrap(["check"], { ...base, STUB_BACKUP_ENABLED: "enabled", STUB_BACKUP_ACTIVE: "inactive" });
      expect(r.code).toBe(1);
      expect(reasons(r)).toEqual(["backup-timer,backup-stamp,pull-stamp"]);
    });

    it("a backup stamp left while the backup timer is off", () => {
      freshDaily();
      put(join(appDir, "last-backup-ok"), 1);
      const r = wrap(["check"], base);
      expect(r.code).toBe(1);
      expect(reasons(r)).toEqual(["backup-after-setup"]);
    });

    it("an enabled portal that is not healthy", () => {
      freshDaily();
      const r = wrap(["check"], { ...base, STUB_PORTAL_ENABLED: "enabled", STUB_HEALTH: "unhealthy", STUB_PORTAL_IMAGE: `${IMAGE}:${SHA}` });
      expect(r.code).toBe(1);
      expect(reasons(r)).toEqual(["portal"]);
    });
  });
});

describe("ai-digest-run manual (a request name in, one engine step or one refusal out)", () => {
  const NOW = 1700000000;
  const HEX = "0123456789abcdef0123456789abcdef";
  const ID = `${NOW}-${HEX}`;
  const manual = () => join(appDir, "manual");
  const requests = () => join(manual(), "requests");
  const state = () => join(manual(), "state");
  const fx = (name: string) => {
    const f = STATE_FIXTURES.find((x) => x.name === name);
    expect(f, `fixture ${name}`).toBeDefined();
    return (f as (typeof STATE_FIXTURES)[number]).line;
  };
  const request = (kind = "fetch", epoch = NOW, hex = HEX) => {
    writeFileSync(join(requests(), `${kind}.${epoch}-${hex}`), "");
    return `${epoch}-${hex}`;
  };
  const stateOf = (id = ID) => readFileSync(join(state(), `${id}.state`), "utf8");
  const env = (kind = "fetch", id = ID, extra: Record<string, string> = {}) => ({
    STUB_EPOCH: String(NOW),
    STUB_REQ_WATCH: join(requests(), `${kind}.${id}`),
    STUB_STATE_WATCH: join(state(), `${id}.state`),
    ...extra,
  });
  const argvStub = (name: string) => stub(name, `echo "ARGV ${name} $*" >>"$STUB_LOG"\nexec /usr/bin/${name} "$@"`);
  const argvTools = ["sed", "awk", "grep", "tr", "cut", "head", "tail"];
  const marker = () => join(appDir, "root", "data", "run-active");

  beforeAll(() => {
    for (const t of argvTools) if (existsSync(`/usr/bin/${t}`)) argvStub(t);
  });
  afterAll(() => {
    for (const t of argvTools) rmSync(join(stubBin, t), { force: true });
  });
  beforeEach(() => {
    mkdirSync(requests(), { recursive: true });
    mkdirSync(state(), { recursive: true });
    chmodSync(manual(), 0o755);
    rmSync(join(dir, "marker-seen"), { force: true });
  });

  it("the fixtures are well formed", () => {
    const re = new RegExp(REQUEST_NAME);
    expect(re.test(`fetch.${ID_EXAMPLE}`)).toBe(true);
    for (const f of STATE_FIXTURES) {
      expect(STATES).toContain(f.state);
      expect(f.line).toContain(`state=${f.state} `);
      if (f.input.reason) expect(REASONS).toContain(f.input.reason);
    }
  });

  it("fetch: runs `step fetch yes no 900 fetch`, the request is gone only after the running state exists", () => {
    request("fetch");
    const r = wrap(["manual"], env());
    expect(r.code).toBe(0);
    expect(r.steps).toEqual(["fetch"]);
    expect(runFor(r, "fetch")).toContain("--env-file");
    expect(r.log).toContain("TIMEOUT --kill-after=30 900 docker run");
    expect(r.log).toContain("FLOCK -n");
    // at flock time: request still there, no state yet; at docker time: the running state is there, request removed
    expect(r.log).toContain("REQ flock present state=absent");
    expect(r.log).toContain("REQ docker absent state=present");
    expect(stateOf()).toBe(`${fx("fetch done (exit 0)")}\n`);
    expect(readdirSync(requests())).toEqual([]);
    expect(readFileSync(join(appDir, "last-manual-end"), "utf8").trim()).toBe(String(NOW));
    const logLines = readFileSync(join(state(), `${ID}.log`), "utf8").split("\n").filter(Boolean);
    expect(logLines[0]).toBe(logStartLine("fetch", ID));
    expect(logLines).toContain("container fetch output");
    expect(logLines[logLines.length - 1]).toBe(logEndLine("fetch", ID, 0));
  });

  it("build-digest: runs `step build-digest no no 300 build-digest` with no --env-file", () => {
    const id = request("build-digest");
    const r = wrap(["manual"], env("build-digest", id));
    expect(r.code).toBe(0);
    expect(r.steps).toEqual(["build-digest"]);
    expect(runFor(r, "build-digest")).not.toContain("--env-file");
    expect(r.log).toContain("TIMEOUT --kill-after=30 300 docker run");
    expect(stateOf(id)).toBe(`id=${id} kind=build-digest state=done requested=${NOW} started=${NOW} ended=${NOW} exit=0 reason=-\n`);
  });

  it.each([
    [1, "build-digest partial (exit 1)", "build-digest"],
    [2, "fetch failed (exit 2)", "fetch"],
    [124, "failed by timeout (exit 124)", "fetch"],
    [137, "failed by timeout (exit 137)", "fetch"],
  ])("engine exit %i is written as the %s state and the wrapper still exits 0", (rc, fixture, kind) => {
    request(kind);
    const r = wrap(["manual"], env(kind, ID, { [`STUB_EXIT_${kind.replace("-", "_")}`]: String(rc) }));
    expect(r.code).toBe(0);
    expect(stateOf()).toBe(`${fx(fixture).replace("kind=fetch", `kind=${kind}`).replace("kind=build-digest", `kind=${kind}`)}\n`);
  });

  const SOON = (min: number) => ({ STUB_NEXT_daily: `@${NOW + min * 60}` });
  it.each<[string, string, Record<string, string>, string]>([
    ["lock busy", "fetch", { STUB_FLOCK_EXIT: "1" }, "scheduled-run-active"],
    ["a timer at now+19 min, fetch", "fetch", SOON(19), "schedule-soon"],
    ["a timer at now+9 min, build-digest", "build-digest", SOON(9), "schedule-soon"],
    ["systemctl failing", "fetch", { STUB_SYSTEMCTL_FAIL: "1" }, "schedule-unknown"],
    ["a garbage timer value", "fetch", { STUB_NEXT_friday: "soon-ish" }, "schedule-unknown"],
    ["a garbage service state", "fetch", { STUB_SHOW_ACTIVE: "banana" }, "schedule-unknown"],
    ["a scheduled service activating", "fetch", { STUB_SHOW_ACTIVE: "activating" }, "scheduled-run-active"],
    ["a scheduled service active", "build-digest", { STUB_SHOW_ACTIVE: "active" }, "scheduled-run-active"],
    ["the newsletter service active", "fetch", { STUB_SHOW_ACTIVE: "failed", STUB_NEWSLETTER_SHOW_ACTIVE: "active" }, "scheduled-run-active"],
  ])("refused: %s", (_name, kind, extra, reason) => {
    const id = request(kind);
    const r = wrap(["manual"], env(kind, id, extra));
    expect(r.code).toBe(0);
    expect(r.log).not.toContain("DOCKER run");
    expect(r.steps).toEqual([]);
    expect(stateOf(id)).toBe(`id=${id} kind=${kind} state=refused requested=${NOW} started=- ended=${NOW} exit=- reason=${reason}\n`);
    expect(readdirSync(requests())).toEqual([]);
    if (reason === "scheduled-run-active" && extra.STUB_FLOCK_EXIT) expect(r.log).toContain("FLOCK -n");
  });

  it("the fixture line of a refusal is the one the wrapper writes", () => {
    request("fetch");
    wrap(["manual"], env("fetch", ID, { STUB_SHOW_ACTIVE: "active" }));
    expect(stateOf()).toBe(`${fx("refused: scheduled-run-active")}\n`);
    request("fetch");
    wrap(["manual"], env("fetch", ID, SOON(19)));
    expect(stateOf()).toBe(`${fx("refused: schedule-soon")}\n`);
  });

  it.each([
    ["fetch", 21, "fetch"],
    ["build-digest", 11, "build-digest"],
    ["fetch", 0, "fetch"],
  ])("%s with the next timer at now+%i min (or disabled) runs", (kind, min, step) => {
    const id = request(kind);
    const extra = min === 0 ? {} : SOON(min);
    const r = wrap(["manual"], env(kind, id, extra));
    expect(r.steps).toEqual([step]);
  });

  it("cooldown: 299 s since the last manual end refuses, 301 s runs", () => {
    request("fetch");
    writeFileSync(join(appDir, "last-manual-end"), `${NOW - 299}\n`);
    const a = wrap(["manual"], env());
    expect(a.steps).toEqual([]);
    expect(stateOf()).toBe(`${fx("refused: cooldown")}\n`);
    request("fetch");
    writeFileSync(join(appDir, "last-manual-end"), `${NOW - 301}\n`);
    expect(wrap(["manual"], env()).steps).toEqual(["fetch"]);
  });

  it("stale: a request 121 s old or 61 s in the future is refused, 119 s old runs", () => {
    for (const [offset, refused] of [
      [-121, true],
      [61, true],
      [-119, false],
    ] as const) {
      rmSync(state(), { recursive: true, force: true });
      mkdirSync(state());
      const id = request("fetch", NOW + offset);
      const r = wrap(["manual"], env("fetch", id));
      expect(r.steps.length, `offset ${offset}`).toBe(refused ? 0 : 1);
      expect(stateOf(id)).toContain(refused ? `state=refused requested=${NOW + offset} started=- ended=${NOW} exit=- reason=stale` : "state=done");
    }
  });

  it("two valid names: the newest runs, the older is removed with no state file and counted in one summary line", () => {
    const old = request("fetch", NOW - 5, "a".repeat(32));
    const newer = request("build-digest", NOW - 1, "b".repeat(32));
    const r = wrap(["manual"], env("build-digest", newer));
    expect(r.steps).toEqual(["build-digest"]);
    expect(existsSync(join(state(), `${old}.state`))).toBe(false);
    expect(stateOf(newer)).toContain("state=done");
    expect(readdirSync(requests())).toEqual([]);
    expect(r.out.split("\n").filter((l) => l.startsWith("run: mode=manual removed="))).toEqual([
      "run: mode=manual removed=1 invalid=0 duplicate=1",
    ]);
  });

  it("a die after the pick (the image is missing) writes failed reason=wrapper, exits 3 and removes the request", () => {
    request("fetch");
    const r = wrap(["manual"], env("fetch", ID, { STUB_IMAGE_MISSING: "1" }));
    expect(r.code).toBe(3);
    expect(r.steps).toEqual([]);
    expect(stateOf()).toBe(`${fx("failed by the wrapper before the engine ran")}\n`);
    expect(readdirSync(requests())).toEqual([]);
  });

  it("a mktemp failure inside step writes failed reason=wrapper after running, exits 3, removes the request", () => {
    request("fetch");
    const r = wrap(["manual"], env("fetch", ID, { STUB_MKTEMP_FAIL: "1" }));
    expect(r.code).toBe(3);
    expect(stateOf()).toBe(`${fx("failed by the wrapper after running")}\n`);
    expect(readdirSync(requests())).toEqual([]);
  });

  it("alert accepts ai-digest-manual.service and usage lists manual", () => {
    const a = wrap(["alert", "ai-digest-manual.service"]);
    expect(a.err).not.toContain("unknown unit");
    expect(a.out).not.toContain("unknown unit");
    expect(a.code).toBe(0);
    expect(wrap([]).err).toContain("manual");
    expect(wrap(["manual", "x"]).code).toBe(2);
  });

  it("empty requests/ exits 0 and writes nothing", () => {
    const r = wrap(["manual"], env());
    expect(r.code).toBe(0);
    expect(r.log).not.toContain("DOCKER run");
    expect(readdirSync(state())).toEqual([]);
  });

  describe("hostile intake", () => {
    it.each([
      ["a wrong kind", `send.${ID}`],
      ["a short hex", `fetch.${NOW}-${HEX.slice(1)}`],
      ["an uppercase hex", `fetch.${NOW}-${HEX.toUpperCase()}`],
      ["a trailing newline", `fetch.${ID}\n`],
      ["a trailing space", `fetch.${ID} `],
      ["a short epoch", `fetch.${NOW - 1_000_000_000}-${HEX}`],
      ["a dotted name", "x..y"],
    ])("%s is removed, never run, nothing is written for it", (_n, name) => {
      writeFileSync(join(requests(), name), "");
      const r = wrap(["manual"], env());
      expect(r.code).toBe(0);
      expect(r.log).not.toContain("DOCKER run");
      expect(readdirSync(requests())).toEqual([]);
      expect(readdirSync(state())).toEqual([]);
      expect(r.out).toContain("run: mode=manual removed=1 invalid=1 duplicate=0");
    });

    it("a symlink with a valid name is removed, its target is left alone and never run", () => {
      const target = join(dir, "symlink-target");
      writeFileSync(target, "keep");
      symlinkSync(target, join(requests(), `fetch.${ID}`));
      const r = wrap(["manual"], env());
      expect(r.code).toBe(0);
      expect(r.log).not.toContain("DOCKER run");
      expect(readdirSync(requests())).toEqual([]);
      expect(readFileSync(target, "utf8")).toBe("keep");
      expect(readdirSync(state())).toEqual([]);
    });

    it("a hostile name next to a valid request: the valid one runs", () => {
      writeFileSync(join(requests(), "junk"), "");
      request("fetch");
      const r = wrap(["manual"], env());
      expect(r.steps).toEqual(["fetch"]);
    });

    it("a directory entry exits 3 with request=invalid type=directory, never descended", () => {
      mkdirSync(join(requests(), `fetch.${ID}`));
      writeFileSync(join(requests(), `fetch.${ID}`, "inner"), "");
      const r = wrap(["manual"], env());
      expect(r.code).toBe(3);
      expect(r.out).toContain("run: mode=manual request=invalid type=directory");
      expect(existsSync(join(requests(), `fetch.${ID}`, "inner"))).toBe(true);
      expect(r.log).not.toContain("DOCKER run");
    });

    it("requests/ as a symlink, manual/ group-writable, state/ missing or a not-owned tree: exit 3, no docker call", () => {
      const cases: Array<[string, () => void, Record<string, string>]> = [
        [
          "requests symlink",
          () => {
            rmSync(requests(), { recursive: true });
            const elsewhere = mkdtempSync(join(dir, "elsewhere-"));
            symlinkSync(elsewhere, requests());
          },
          {},
        ],
        ["manual group-writable", () => chmodSync(manual(), 0o775), {}],
        ["state missing", () => rmSync(state(), { recursive: true }), {}],
        ["manual not owned", () => undefined, { STUB_FIND_NOT_OWNED: "1" }],
      ];
      for (const [name, arrange, extra] of cases) {
        rmSync(manual(), { recursive: true, force: true });
        mkdirSync(requests(), { recursive: true });
        mkdirSync(state());
        chmodSync(manual(), 0o755);
        arrange();
        const r = wrap(["manual"], { STUB_EPOCH: String(NOW), ...extra });
        expect(r.code, name).toBe(3);
        expect(r.log, name).not.toContain("DOCKER run");
      }
    });
  });

  describe("the log", () => {
    const SECRET = "top-secret-mail-pass";
    const QUOTED = "quotedsecretvalue99";
    const readLog = () => readFileSync(join(state(), `${ID}.log`), "utf8");

    it("400 lines at most: 401 output lines give 400 and one truncation line", () => {
      request("fetch");
      const out = Array.from({ length: 400 }, (_, i) => `line ${i + 2}`).join("\n") + "\n";
      wrap(["manual"], env("fetch", ID, { STUB_OUT_fetch: out }));
      const lines = readLog().split("\n").filter(Boolean);
      expect(lines).toHaveLength(1 + 400 + 1 + 1);
      expect(lines[401]).toBe(truncationLine(401));
      expect(lines[0]).toBe(logStartLine("fetch", ID));
      expect(lines[402]).toBe(logEndLine("fetch", ID, 0));
    });

    it("64 KiB at most, even when a secret sits on the line the cut falls in; the secret never reaches any output", () => {
      writeFileSync(join(appDir, "secrets.env"), `${SECRETS_MARK}\nAPI_KEY="${QUOTED}"\n# comment=notasecretvalue\n`);
      request("fetch");
      const filler = "x".repeat(1000);
      const lines = Array.from({ length: 100 }, (_, i) => (i >= 62 && i <= 68 ? `${filler.slice(0, 900)} ${SECRET} ${QUOTED}` : filler));
      const r = wrap(["manual"], env("fetch", ID, { STUB_OUT_fetch: `${lines.join("\n")}\n` }));
      const text = readLog();
      expect(statSync(join(state(), `${ID}.log`)).size).toBeLessThanOrEqual(LOG_MAX_BYTES);
      expect(text).toContain("log: truncated lines=101");
      for (const where of [text, stateOf(), r.out, r.err, r.log]) {
        expect(where).not.toContain(SECRET);
        expect(where).not.toContain(QUOTED);
      }
    });

    it("masks secret values, also split by an ANSI escape, and hides URL userinfo; strips control bytes", () => {
      writeFileSync(join(appDir, "secrets.env"), `${SECRETS_MARK}\nAPI_KEY="${QUOTED}"\n`);
      request("fetch");
      const out = [
        `leak ${SECRET} end`,
        `quoted ${QUOTED}`,
        "split top-secret\\033[0m-mail-pass",
        "url https://u:p@h.example/x",
        "ctl a\\033[31mred\\033[0m\\007\\000b\\tc",
      ].join("\\n");
      const r = wrap(["manual"], env("fetch", ID, { STUB_OUT_fetch: `${out}\\n` }));
      const text = readLog();
      expect(text).toContain("leak *** end");
      expect(text).toContain("quoted ***");
      expect(text).toContain("split ***");
      expect(text).toContain("https://***@h.example/x");
      expect(text).toContain("ctl aredb\tc");
      for (const where of [text, stateOf(), r.out, r.err, r.log]) {
        expect(where).not.toContain(SECRET);
        expect(where).not.toContain(QUOTED);
        expect(where).not.toContain("u:p@");
      }
      // the value is never an argument of a helper process (the argv stubs log them into STUB_LOG, i.e. r.log)
      expect(r.log).toContain("ARGV sed");
    });
  });

  it("retention: 12 runs keep the newest 10 state/log pairs", () => {
    for (let i = 1; i <= 11; i++) {
      const id = `${NOW - 100000 + i}-${String(i).padStart(32, "0")}`;
      writeFileSync(join(state(), `${id}.state`), "x\n");
      writeFileSync(join(state(), `${id}.log`), "x\n");
    }
    request("fetch");
    wrap(["manual"], env());
    const names = readdirSync(state()).sort();
    expect(names.filter((n) => n.endsWith(".state"))).toHaveLength(10);
    expect(names.filter((n) => n.endsWith(".log"))).toHaveLength(10);
    expect(names).toContain(`${ID}.state`);
    expect(names.some((n) => n.startsWith(`${NOW - 100000 + 1}-`))).toBe(false);
    expect(names.some((n) => n.startsWith(`${NOW - 100000 + 2}-`))).toBe(false);
    expect(names.some((n) => n.startsWith(`${NOW - 100000 + 3}-`))).toBe(true);
  });

  it("retention: a refusal also keeps only the newest 10 state files", () => {
    for (let i = 1; i <= 11; i++) {
      const id = `${NOW - 100000 + i}-${String(i).padStart(32, "0")}`;
      writeFileSync(join(state(), `${id}.state`), "x\n");
    }
    request("fetch");
    const r = wrap(["manual"], env("fetch", ID, { STUB_FLOCK_EXIT: "1" }));
    expect(r.code).toBe(0);
    const names = readdirSync(state()).filter((n) => n.endsWith(".state"));
    expect(names).toHaveLength(10);
    expect(names).toContain(`${ID}.state`);
    expect(readFileSync(join(state(), `${ID}.state`), "utf8")).toContain("reason=scheduled-run-active");
  });

  it("while the step runs, <id>.log already holds the start line (the portal opens the log at „W toku”)", () => {
    request("fetch");
    const r = wrap(["manual"], env("fetch", ID, { STUB_MARKER_SRC: join(state(), `${ID}.log`) }));
    expect(r.code).toBe(0);
    expect(readFileSync(join(dir, "marker-seen"), "utf8")).toBe(`${logStartLine("fetch", ID)}\n`);
  });

  it("the wrapper's request regex is the shared fixture's REQUEST_NAME, byte for byte", () => {
    expect(readFileSync(WRAPPER, "utf8")).toContain(`\nMANUAL_REQ_RE='${REQUEST_NAME}'\n`);
  });

  describe("run-active", () => {
    it("a manual run never creates run-active, whether it runs or is refused", () => {
      request("fetch");
      wrap(["manual"], env("fetch", ID, { STUB_MARKER_SRC: marker() }));
      expect(existsSync(join(dir, "marker-seen"))).toBe(false);
      expect(existsSync(marker())).toBe(false);
      request("fetch");
      wrap(["manual"], env("fetch", ID, { STUB_FLOCK_EXIT: "1", STUB_MARKER_SRC: marker() }));
      expect(existsSync(marker())).toBe(false);
    });

    it("a run-active written beforehand by another mode is still there after it", () => {
      writeFileSync(marker(), "mode=daily started=1699999000\n");
      request("fetch");
      wrap(["manual"], env());
      expect(readFileSync(marker(), "utf8")).toBe("mode=daily started=1699999000\n");
      request("fetch");
      wrap(["manual"], env("fetch", ID, { STUB_FLOCK_EXIT: "1" }));
      expect(readFileSync(marker(), "utf8")).toBe("mode=daily started=1699999000\n");
    });

    it("lock_nowait sweeps leftovers like lock", () => {
      writeFileSync(join(appDir, ".run-out.x"), "leftover");
      request("fetch");
      wrap(["manual"], env());
      expect(existsSync(join(appDir, ".run-out.x"))).toBe(false);
    });
  });

  it("record-run is never called for manual", () => {
    request("fetch");
    const r = wrap(["manual"], env());
    expect(r.record).toBeUndefined();
    expect(r.log).not.toContain("STEP record-run");
  });
});

describe("ai-digest-run daily: settings-store and pull-stamp alarms", () => {
  const NOW = 1700000000;
  const HOUR = 3600;
  const stampFile = () => join(appDir, "last-daily-ok");
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily alert=")) ?? "";
  const summarise = (exit: string, header: string, extra = "") => ({
    STUB_EPOCH: String(NOW),
    STUB_EXIT_summarise: exit,
    STUB_OUT_summarise: `${header}\n${extra}`,
  });
  const H = (w: string) => `summarise: 3 waiting model=m prompt=image/abcd1234 post_prompt=image/abcd1234 settings=${w}`;
  function pull(ageHours: number) {
    mkdirSync(join(dir, "pull"), { recursive: true });
    const f = join(dir, "pull", "last-pull");
    writeFileSync(f, `${NOW - ageHours * HOUR}\n`);
    chmodSync(f, 0o600);
  }
  const on = { STUB_EPOCH: String(NOW), STUB_BACKUP_ENABLED: "enabled" };
  // Phase 4: an enabled backup timer also probes last-backup-ok; these rows are about the pull stamp, so it is fresh.
  beforeEach(() => {
    const f = join(appDir, "last-backup-ok");
    writeFileSync(f, `${NOW - HOUR}\n`);
    chmodSync(f, 0o600);
  });

  it("settings=too_new with exit 0 alerts settings-store, exit 2, stamp still written, record carries the token", () => {
    const r = wrap(["daily"], summarise("0", H("too_new")));
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=settings-store");
    expect(r.code).toBe(2);
    expect(existsSync(stampFile())).toBe(true);
    expect(r.record).toContain("settings-store");
  });

  it("settings=unreadable with exit 1 and a stopped: line: both reasons, exit 2, stamp withheld", () => {
    const r = wrap(["daily"], summarise("1", H("unreadable"), "stopped: 3 failures in a row not_tried=4\n"));
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=settings-store,summarise-stopped");
    expect(r.code).toBe(2);
    expect(existsSync(stampFile())).toBe(false);
  });

  it.each(["ok", "absent"])("settings=%s is quiet", (w) => {
    const r = wrap(["daily"], summarise("0", H(w)));
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
    expect(r.code).toBe(0);
  });

  it("backup timer enabled, pull stamp 31 h: stale line, pull-stamp, exit 2, stamp written", () => {
    pull(31);
    const r = wrap(["daily"], on);
    expect(r.out).toContain("run: mode=daily pull_ok=31h stale\n");
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=pull-stamp");
    expect(r.code).toBe(2);
    expect(existsSync(stampFile())).toBe(true);
  });

  it("pull stamp 29 h is quiet; a missing one alerts", () => {
    pull(29);
    const a = wrap(["daily"], on);
    expect(a.out).toContain("run: mode=daily pull_ok=29h\n");
    expect(alertLine(a)).toBe("run: mode=daily alert=no");
    rmSync(join(dir, "pull"), { recursive: true, force: true });
    const b = wrap(["daily"], on);
    expect(b.out).toContain("run: mode=daily pull_ok=missing\n");
    expect(alertLine(b)).toBe("run: mode=daily alert=yes reasons=pull-stamp");
  });

  it("backup timer not enabled: no pull_ok line, no reason", () => {
    const r = wrap(["daily"], { STUB_EPOCH: String(NOW) });
    expect(r.out).not.toContain("pull_ok");
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
  });

  it("an advisory reason next to a real one withholds the stamp", () => {
    pull(31);
    const r = wrap(["daily"], { ...on, STUB_EXIT_fetch: "2" });
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=fetch-exit2,pull-stamp");
    expect(existsSync(stampFile())).toBe(false);
  });

  it("check mode keeps printing mode=check for the pull stamp", () => {
    pull(2);
    mkdirSync(appDir, { recursive: true });
    writeFileSync(join(appDir, "last-backup-ok"), `${NOW - HOUR}\n`, { mode: 0o600 });
    writeFileSync(stampFile(), `${NOW - HOUR}\n`, { mode: 0o600 });
    const r = wrap(["check"], on);
    expect(r.out).toContain("run: mode=check pull_ok=2h\n");
  });
});

describe("ai-digest-run check: the manual path unit (fixture table shared with ad-ops status)", () => {
  const NOW = 1700000000;
  const checkReasons = (r: ReturnType<typeof wrap>) => /--reasons (\S+)/.exec(r.record ?? "")?.[1].split(",") ?? [];
  const name = (age: number) => `fetch.${NOW - age}-0123456789abcdef0123456789abcdef`;

  function spool(kind: string) {
    if (kind === "none") return;
    const req = join(appDir, "manual", "requests");
    mkdirSync(req, { recursive: true });
    if (kind === "fresh") writeFileSync(join(req, name(NOT_PICKED_UP_SECONDS - 10)), "");
    if (kind === "orphan") writeFileSync(join(req, name(NOT_PICKED_UP_SECONDS + 1)), "");
  }
  function fresh() {
    const f = join(appDir, "last-daily-ok");
    writeFileSync(f, `${NOW - 3600}\n`);
    chmodSync(f, 0o600);
  }

  it.each(MANUAL_PATH_FIXTURES)("$name", (fx) => {
    fresh();
    spool(fx.spool);
    const r = wrap(["check"], { STUB_EPOCH: String(NOW), STUB_MP_ENABLED: fx.enabled, STUB_MP_ACTIVE: fx.active, STUB_MP_RESULT: fx.result });
    const w = fx.words;
    expect(r.out).toContain(`run: mode=check manual_path=${w.path} active=${w.active} result=${w.result} orphan=${w.orphan}\n`);
    expect(checkReasons(r).includes("manual-path")).toBe(fx.alarm);
    expect(checkReasons(r).includes("systemctl-unknown")).toBe(fx.systemctlUnknown === true);
    expect(r.code).toBe(fx.alarm || fx.systemctlUnknown ? 1 : 0);
  });

  it("an orphan exactly at the bound is no orphan yet", () => {
    fresh();
    mkdirSync(join(appDir, "manual", "requests"), { recursive: true });
    writeFileSync(join(appDir, "manual", "requests", name(NOT_PICKED_UP_SECONDS)), "");
    const r = wrap(["check"], { STUB_EPOCH: String(NOW) });
    expect(r.out).toContain("orphan=no\n");
  });

  it("a name that is not a request never counts as an orphan", () => {
    fresh();
    mkdirSync(join(appDir, "manual", "requests"), { recursive: true });
    writeFileSync(join(appDir, "manual", "requests", "fetch.1600000000-nothex"), "");
    const r = wrap(["check"], { STUB_EPOCH: String(NOW) });
    expect(r.out).toContain("orphan=no\n");
    expect(checkReasons(r)).toEqual([]);
  });
});

describe("ai-digest-run friday: recipients reasons", () => {
  const WEEK = "2026-W47";
  const reasonsOf = (r: ReturnType<typeof wrap>) => {
    const a = ((r.record as string) ?? "").split(`${IMAGE}:${SHA} `)[1]?.split(" ") ?? [];
    const i = a.indexOf("--reasons");
    return i < 0 ? "" : a[i + 1];
  };
  const sentLine = (tail = "") => `send: week=${WEEK} sent message_id=<x> response="250 ok"${tail}\n`;

  it("a store fallback on exit 1 records recipients-store", () => {
    const r = wrap(["friday"], {
      STUB_EXIT_send: "1",
      STUB_OUT_send: `send: recipients=env count=1 store=too_new\n${sentLine()}`,
    });
    expect(reasonsOf(r)).toBe("recipients-store");
  });

  it.each(["unreadable", "invalid", "no_root"])("store=%s with exit 0 records recipients-store and raises the exit (OB-243)", (w) => {
    const r = wrap(["friday"], { STUB_OUT_send: `send: recipients=env count=1 store=${w}\n${sentLine()}` });
    expect(reasonsOf(r)).toBe("recipients-store");
    expect(r.code).toBe(1);
  });

  it("a rejected address at the line end records recipients-rejected", () => {
    const r = wrap(["friday"], {
      STUB_EXIT_send: "1",
      STUB_OUT_send: `send: recipients=data count=2\n${sentLine(" rejected=1")}`,
    });
    expect(reasonsOf(r)).toBe("recipients-rejected");
  });

  it("both words are recorded once, in order", () => {
    const r = wrap(["friday"], {
      STUB_EXIT_send: "1",
      STUB_OUT_send: `send: recipients=env count=1 store=unreadable\n${sentLine(" rejected=2")}${sentLine(" rejected=1")}`,
    });
    expect(reasonsOf(r)).toBe("recipients-store,recipients-rejected");
  });

  it("a healthy list and an old image's output (no recipients= line) are quiet", () => {
    const ok = wrap(["friday"], { STUB_OUT_send: `send: recipients=data count=2\n${sentLine()}` });
    expect(reasonsOf(ok)).toBe("");
    rmSync(join(appDir, "recipients-configured"), { force: true }); // the healthy run wrote it; an old image with a list in use is Phase 2's alarm
    const old = wrap(["friday"], { STUB_OUT_send: sentLine() });
    expect(reasonsOf(old)).toBe("");
    const oldFail = wrap(["friday"], { STUB_EXIT_send: "1", STUB_OUT_send: "send: week=2026-W47 failed marker=cleared\n" });
    expect(reasonsOf(oldFail)).toBe("");
  });
});

describe("ai-digest-run: engine line seam (fault tails)", () => {
  const reasonsOf = (r: ReturnType<typeof wrap>) => {
    const a = ((r.record as string) ?? "").split(`${IMAGE}:${SHA} `)[1]?.split(" ") ?? [];
    const i = a.indexOf("--reasons");
    return i < 0 ? "" : a[i + 1];
  };
  const run = (kind: "summarise" | "send", line: string) =>
    kind === "summarise"
      ? wrap(["daily"], { STUB_EXIT_summarise: "0", STUB_OUT_summarise: `${line}\n` })
      : wrap(["friday"], { STUB_OUT_send: `${line}\nsend: week=2026-W47 sent message_id=<x> response="250 ok"\n` });

  it("the script spells both EREs exactly as the fixtures do", () => {
    const script = readFileSync(WRAPPER, "utf8");
    expect(script).toContain(SUMMARISE_SETTINGS_WORD_ERE);
    expect(script).toContain(`grep -qE '${RECIPIENTS_STORE_ERE}'`);
  });

  it.each([...OLD_IMAGE_LINES.map((f) => ["old", f] as const), ...NEW_IMAGE_LINES.map((f) => ["new", f] as const)])(
    "%s image line %# records its reason through the real script",
    (_which, f) => {
      const r = run(f.kind, f.line);
      expect(reasonsOf(r)).toContain(f.reason);
    },
  );

  it("new and old image lines of one case record the same reasons", () => {
    OLD_IMAGE_LINES.forEach((old, i) => {
      const neu = NEW_IMAGE_LINES[i]!;
      expect(reasonsOf(run(neu.kind, neu.line))).toBe(reasonsOf(run(old.kind, old.line)));
    });
  });
});

describe("ai-digest-run friday: reasons line (OB-215) and the widened rejected pattern (OB-223)", () => {
  const WEEK = "2026-W47";
  const sentLine = (tail = "") => `send: week=${WEEK} sent message_id=<x> response="250 ok"${tail}\n`;
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").filter((l) => l.startsWith("run: mode=friday alert="));
  const reasonsOf = (r: ReturnType<typeof wrap>) => {
    const a = ((r.record as string) ?? "").split(`${IMAGE}:${SHA} `)[1]?.split(" ") ?? [];
    const i = a.indexOf("--reasons");
    return i < 0 ? "" : a[i + 1];
  };

  it("alert=yes with the reasons when the exit alerts", () => {
    const r = wrap(["friday"], {
      STUB_EXIT_send: "1",
      STUB_OUT_send: `send: recipients=env count=1 store=unreadable | SqliteError SQLITE_NOTADB\n${sentLine()}`,
    });
    expect(alertLine(r)).toEqual(["run: mode=friday alert=yes reasons=recipients-store"]);
    expect(FRIDAY_REASONS_LINE_RE.test(alertLine(r)[0]!)).toBe(true);
  });

  it("alert=yes without reasons when only the exit code alerts", () => {
    const r = wrap(["friday"], { STUB_EXIT_build_digest: "1" });
    expect(alertLine(r)).toEqual(["run: mode=friday alert=yes"]);
    expect(FRIDAY_REASONS_LINE_RE.test(alertLine(r)[0]!)).toBe(true);
  });

  it("alert=yes with reasons when the fallback send succeeded (exit 0 from the engine, raised by the wrapper)", () => {
    const r = wrap(["friday"], { STUB_OUT_send: `send: recipients=env count=1 store=too_new\n${sentLine()}` });
    expect(r.code).toBe(1);
    expect(alertLine(r)).toEqual(["run: mode=friday alert=yes reasons=recipients-store"]);
    expect(FRIDAY_REASONS_LINE_RE.test(alertLine(r)[0]!)).toBe(true);
  });

  it("alert=no, no reasons on a clean run; the line comes before the record and the exit line", () => {
    const r = wrap(["friday"]);
    expect(alertLine(r)).toEqual(["run: mode=friday alert=no"]);
    // the trigger line of the list unit comes after the alert line and is not part of this contract
    const lines = r.out.split("\n").filter(Boolean).filter((l) => !l.startsWith("run: mode=friday newsletter="));
    expect(lines.slice(-3)[0]).toBe("run: mode=friday alert=no");
    expect(lines.slice(-1)[0]).toBe("run: mode=friday exit=0");
  });

  it("no alert line when the weekday gate stops the run", () => {
    const r = wrap(["friday"], { STUB_WEEKDAY: "1" });
    expect(alertLine(r)).toEqual([]);
  });

  it("a `sent rejected=1` line (no text between) records recipients-rejected; the previous pattern missed it", () => {
    const r = wrap(["friday"], { STUB_EXIT_send: "1", STUB_OUT_send: `send: week=${WEEK} sent rejected=1\n` });
    expect(reasonsOf(r)).toBe("recipients-rejected");
    expect(new RegExp(SENT_REJECTED_ERE).test(`send: week=${WEEK} sent rejected=1`)).toBe(true);
    expect(new RegExp(SENT_REJECTED_ERE_PREVIOUS).test(`send: week=${WEEK} sent rejected=1`)).toBe(false);
  });

  it("the old image's sent line still matches the new pattern, and the script spells it verbatim", () => {
    expect(new RegExp(SENT_REJECTED_ERE).test(`send: week=${WEEK} sent message_id=<x> response="250 ok" rejected=1`)).toBe(true);
    expect(readFileSync(WRAPPER, "utf8")).toContain(`grep -qE '${SENT_REJECTED_ERE}'`);
  });

  it.each([...OLD_IMAGE_LINES, ...NEW_IMAGE_LINES].filter((f) => f.kind === "send"))(
    "the line of %# is printed on the Friday line as recipients-store",
    (f) => {
      const r = wrap(["friday"], { STUB_OUT_send: `${f.line}\n${sentLine()}` });
      expect(alertLine(r)).toEqual(["run: mode=friday alert=yes reasons=recipients-store"]);
    },
  );
});

describe("ai-digest-run friday: Phase 2 alarms (OB-213, OB-214, OB-222, OB-243, OB-238)", () => {
  const WEEK = "2026-W47";
  const sent = `send: week=${WEEK} sent message_id=<x> response="250 ok"\n`;
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").filter((l) => l.startsWith("run: mode=friday alert="));
  const reasonsOf = (r: ReturnType<typeof wrap>) => {
    const a = ((r.record as string) ?? "").split(`${IMAGE}:${SHA} `)[1]?.split(" ") ?? [];
    const i = a.indexOf("--reasons");
    return i < 0 ? "" : a[i + 1];
  };
  const settingsDb = () => writeFileSync(join(appDir, "root", "data", "settings.db"), "x");
  const marker = () => join(appDir, "recipients-configured");

  it("a pre-S-09 sent line with settings.db present records recipients-ignored, exit 1, alert=yes", () => {
    settingsDb();
    const r = wrap(["friday"], { STUB_OUT_send: `${PRE_S09_SEND_LINES[0]}\n` });
    expect(reasonsOf(r)).toBe("recipients-ignored");
    expect(r.code).toBeGreaterThanOrEqual(1);
    expect(alertLine(r)).toEqual(["run: mode=friday alert=yes reasons=recipients-ignored"]);
    expect(FRIDAY_REASONS_LINE_RE.test(alertLine(r)[0]!)).toBe(true);
  });

  it("the marker alone (settings.db gone) also records recipients-ignored", () => {
    writeFileSync(marker(), "1700000000\n", { mode: 0o600 });
    const r = wrap(["friday"], { STUB_OUT_send: sent });
    expect(reasonsOf(r)).toBe("recipients-ignored");
  });

  it("neither settings.db nor marker: quiet, exit 0", () => {
    const r = wrap(["friday"], { STUB_OUT_send: sent });
    expect(reasonsOf(r)).toBe("");
    expect(r.code).toBe(0);
  });

  it("no sent line (already sent) is quiet even with settings.db", () => {
    settingsDb();
    const r = wrap(["friday"], { STUB_OUT_send: `send: week=${WEEK} already sent at 2026-11-20; nothing sent\n` });
    expect(reasonsOf(r)).toBe("");
  });

  it("an edition sent line with a rejected tail records recipients-rejected; one without recipients= and with settings.db records recipients-ignored", () => {
    const rejected = NEW_SENT_LINES.find((l) => l.includes("edition=2026-W47-5") && l.endsWith("rejected=2"))!;
    const plain = NEW_SENT_LINES.find((l) => l.endsWith('response="250 ok"') && l.includes("edition="))!;
    const a = wrap(["friday"], { STUB_EXIT_send: "1", STUB_OUT_send: `send: recipients=data count=2\n${rejected}\n` });
    expect(reasonsOf(a)).toBe("recipients-rejected");
    settingsDb();
    const b = wrap(["friday"], { STUB_OUT_send: `${plain}\n` });
    expect(reasonsOf(b)).toBe("recipients-ignored");
  });

  it("an image that prints recipients= is never ignored", () => {
    settingsDb();
    const r = wrap(["friday"], { STUB_OUT_send: `send: recipients=data count=2\n${sent}` });
    expect(reasonsOf(r)).toBe("");
    expect(r.code).toBe(0);
  });

  it("recipients=data writes the marker (mode 600, an epoch); clean recipients=env removes it; store= keeps it", () => {
    wrap(["friday"], { STUB_OUT_send: `send: recipients=data count=2\n${sent}`, STUB_EPOCH: "1700000000" });
    expect(statSync(marker()).mode & 0o777).toBe(0o600);
    expect(readFileSync(marker(), "utf8")).toMatch(/^[0-9]{1,12}\n$/);
    wrap(["friday"], { STUB_OUT_send: `send: recipients=env count=1 store=unreadable\n${sent}` });
    expect(existsSync(marker())).toBe(true);
    wrap(["friday"], { STUB_OUT_send: `send: recipients=env count=1\n${sent}` });
    expect(existsSync(marker())).toBe(false);
  });

  it("a symlinked marker is never followed", () => {
    const target = join(dir, "elsewhere-marker");
    writeFileSync(target, "keep\n");
    symlinkSync(target, marker());
    wrap(["friday"], { STUB_OUT_send: `send: recipients=data count=2\n${sent}` });
    expect(readFileSync(target, "utf8")).toBe("keep\n");
  });

  it("recipients-store prints store_fault= with the code, the name only, or none", () => {
    const run = (tail: string) =>
      wrap(["friday"], { STUB_OUT_send: `send: recipients=env count=1 store=unreadable${tail}\n${sent}` }).out
        .split("\n")
        .filter((l) => l.startsWith("run: mode=friday store_fault="));
    expect(run(" | SqliteError SQLITE_NOTADB")).toEqual(["run: mode=friday store_fault=SQLITE_NOTADB"]);
    expect(run(" | TypeError")).toEqual(["run: mode=friday store_fault=TypeError"]);
    expect(run(" | has an address a@b.invalid in it")).toEqual(["run: mode=friday store_fault=none"]);
    expect(run("")).toEqual(["run: mode=friday store_fault=none"]);
  });

  it("every Friday reason raises the exit and says alert=yes", () => {
    const r = wrap(["friday"], { STUB_OUT_send: `send: recipients=data count=2\n${sent.trimEnd()} rejected=1\n` });
    expect(reasonsOf(r)).toBe("recipients-rejected");
    expect(r.code).toBe(1);
    expect(alertLine(r)).toEqual(["run: mode=friday alert=yes reasons=recipients-rejected"]);
  });

  it.each(NEW_SENT_LINES)("rollback: new sent line %# still matches SENT_REJECTED_ERE only when it ends rejected=", (l) => {
    expect(new RegExp(SENT_REJECTED_ERE).test(l)).toBe(l.includes(" rejected="));
  });

  it("rollback: the previous wrapper's ERE matches the old words but not no_root", () => {
    const prev = new RegExp(RECIPIENTS_STORE_ERE_PREVIOUS);
    expect(prev.test("send: recipients=env count=1 store=unreadable | SqliteError SQLITE_NOTADB")).toBe(true);
    expect(prev.test(NO_ROOT_SEND_LINE)).toBe(false);
    expect(new RegExp(RECIPIENTS_STORE_ERE).test(NO_ROOT_SEND_LINE)).toBe(true);
  });

  it("privacy: an address in send free text never reaches a run: line", () => {
    settingsDb();
    const r = wrap(["friday"], {
      STUB_EXIT_send: "1",
      STUB_OUT_send: `send: recipients=env count=1 store=unreadable | has zz@leak.invalid\nsend: week=${WEEK} sent response="250 zz@leak.invalid" rejected=1\n`,
    });
    const runLines = r.out.split("\n").filter((l) => l.startsWith("run: ")).join("\n");
    expect(runLines + (r.record ?? "")).not.toContain("leak.invalid");
  });
});

describe("ai-digest-run daily: Phase 3 settings-store alarms (OB-219, OB-225, OB-226, OB-235, OB-238)", () => {
  const NOW = 1700000000;
  const HOUR = 3600;
  const HEAD = "summarise: 3 waiting model=m prompt=image/abcd1234 post_prompt=image/abcd1234";
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily alert=")) ?? "";
  const reasonsOf = (r: ReturnType<typeof wrap>) => /alert=yes reasons=(\S+)/.exec(alertLine(r))?.[1] ?? "";
  const night = (exit: string, header: string, epoch = NOW) => ({ STUB_EPOCH: String(epoch), STUB_EXIT_summarise: exit, STUB_OUT_summarise: `${header}\n` });
  const configured = () => join(appDir, "settings-configured");
  const since = () => join(appDir, "settings-store-since");
  const stampFile = () => join(appDir, "last-daily-ok");
  const faultLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").filter((l) => l.startsWith("run: mode=daily settings_fault="));

  it("an unknown store word alarms settings-store (allow-list), exit 2", () => {
    const r = wrap(["daily"], night("0", `${HEAD} settings=weird`));
    expect(reasonsOf(r)).toBe("settings-store");
    expect(r.code).toBe(2);
  });

  it("summarise exit 2 after a settings=unreadable header: both reasons (the grep runs before the rc>=2 return)", () => {
    const r = wrap(["daily"], night("2", `${HEAD} settings=unreadable | SqliteError SQLITE_NOTADB`));
    expect(reasonsOf(r)).toBe("settings-store,summarise-exit2");
    expect(faultLine(r)).toEqual(["run: mode=daily settings_fault=SQLITE_NOTADB"]);
  });

  it("settings=ok writes the configured marker (mode 600, an epoch) and is quiet", () => {
    const r = wrap(["daily"], night("0", `${HEAD} settings=ok`));
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
    expect(readFileSync(configured(), "utf8")).toBe(`${NOW}\n`);
    expect(statSync(configured()).mode & 0o777).toBe(0o600);
  });

  it("settings=absent after a configured store: settings-lost, advisory (stamp written), exit 2", () => {
    writeFileSync(configured(), `${NOW - 5 * HOUR}\n`, { mode: 0o600 });
    const r = wrap(["daily"], night("0", `${HEAD} settings=absent`));
    expect(reasonsOf(r)).toBe("settings-lost");
    expect(r.code).toBe(2);
    expect(existsSync(stampFile())).toBe(true);
    expect(existsSync(since())).toBe(true);
  });

  it("settings=absent without the marker is quiet and leaves no since-stamp", () => {
    const r = wrap(["daily"], night("0", `${HEAD} settings=absent`));
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
    expect(existsSync(since())).toBe(false);
  });

  it.each([
    ["code present", "SqliteError SQLITE_NOTADB", "SQLITE_NOTADB"],
    ["name only", "Error", "Error"],
    ["free text is not a tail", "boom at /srv/x secret", "none"],
  ])("settings_fault=%s", (_n, tail, word) => {
    const r = wrap(["daily"], night("0", `${HEAD} settings=unreadable | ${tail}`));
    expect(faultLine(r)).toEqual([`run: mode=daily settings_fault=${word}`]);
    expect(r.out.split("\n").filter((l) => l.startsWith("run: ") && l.includes("/srv/x"))).toEqual([]);
    expect(r.record ?? "").not.toContain("/srv/x");
  });

  it("no tail at all prints settings_fault=none; a quiet night prints no fault line", () => {
    expect(faultLine(wrap(["daily"], night("0", `${HEAD} settings=too_new`)))).toEqual(["run: mode=daily settings_fault=none"]);
    expect(faultLine(wrap(["daily"], night("0", `${HEAD} settings=ok`)))).toEqual([]);
  });

  it("since-stamp: written on the first bad night, kept on the second, removed on a clean night, untouched without a header", () => {
    wrap(["daily"], night("0", `${HEAD} settings=unreadable`, NOW));
    expect(readFileSync(since(), "utf8")).toBe(`${NOW}\n`);
    wrap(["daily"], night("0", `${HEAD} settings=unreadable`, NOW + 24 * HOUR));
    expect(readFileSync(since(), "utf8")).toBe(`${NOW}\n`);
    wrap(["daily"], night("0", HEAD, NOW + 48 * HOUR));
    expect(existsSync(since())).toBe(true);
    wrap(["daily"], night("0", `${HEAD} settings=ok`, NOW + 72 * HOUR));
    expect(existsSync(since())).toBe(false);
  });

  describe("check: settings-store-repeat", () => {
    const checkReasons = (r: ReturnType<typeof wrap>) => /--reasons (\S+)/.exec(r.record ?? "")?.[1].split(",") ?? [];
    const prep = (ageH: number | null) => {
      writeFileSync(stampFile(), `${NOW - HOUR}\n`, { mode: 0o600 });
      if (ageH !== null) writeFileSync(since(), `${NOW - ageH * HOUR}\n`, { mode: 0o600 });
    };
    it("80 h old alarms, 20 h old does not, absent prints no line", () => {
      prep(80);
      const a = wrap(["check"], { STUB_EPOCH: String(NOW) });
      expect(a.out).toContain("run: mode=check settings_store_since=80h stale\n");
      expect(checkReasons(a)).toContain("settings-store-repeat");
      rmSync(since());
      prep(20);
      const b = wrap(["check"], { STUB_EPOCH: String(NOW) });
      expect(b.out).toContain("run: mode=check settings_store_since=20h\n");
      expect(checkReasons(b)).not.toContain("settings-store-repeat");
      rmSync(since());
      const c = wrap(["check"], { STUB_EPOCH: String(NOW) });
      expect(c.out).not.toContain("settings_store_since");
      expect(checkReasons(c)).not.toContain("settings-store-repeat");
    });
  });

  describe("rollback safety (image x wrapper)", () => {
    it("the new image's retry header matches the previous wrapper's ERE and the new word ERE", () => {
      expect(SETTINGS_HEADERS.retry).toMatch(new RegExp(SUMMARISE_SETTINGS_ERE_PREVIOUS));
      expect(SETTINGS_HEADERS.retry).toMatch(new RegExp(SUMMARISE_SETTINGS_WORD_ERE));
    });
    it.each(OLD_IMAGE_LINES.filter((f) => f.kind === "summarise"))("previous image line %# gives settings-store under the new wrapper", (f) => {
      expect(reasonsOf(wrap(["daily"], night("0", f.line)))).toBe("settings-store");
    });
    it("a pre-S-07 header (no settings=) adds nothing", () => {
      const r = wrap(["daily"], night("0", SETTINGS_HEADERS.none));
      expect(alertLine(r)).toBe("run: mode=daily alert=no");
      expect(existsSync(configured())).toBe(false);
    });
    it.each(NEW_IMAGE_LINES.filter((f) => f.kind === "summarise"))("new image line %# gives settings-store and a fault line", (f) => {
      const r = wrap(["daily"], night("0", f.line));
      expect(reasonsOf(r)).toBe("settings-store");
      expect(faultLine(r)).toHaveLength(1);
      expect(DAILY_ALERT_LINE_RE.test(alertLine(r))).toBe(true);
    });
    it("settings-lost alone gets the advisory subject path (line matches DAILY_ALERT_LINE_RE, token in the advisory set)", () => {
      writeFileSync(configured(), `${NOW}\n`, { mode: 0o600 });
      const r = wrap(["daily"], night("0", SETTINGS_HEADERS.absent));
      expect(DAILY_ALERT_LINE_RE.test(alertLine(r))).toBe(true);
      expect(ADVISORY_REASONS).toContain("settings-lost");
    });
  });
});

describe("ai-digest-run Phase 4: active orphan, systemctl unknown, backup freshness", () => {
  const NOW = 1700000000;
  const HOUR = 3600;
  const reasons = (r: ReturnType<typeof wrap>) => /--reasons (\S+)/.exec(r.record ?? "")?.[1].split(",") ?? [];
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily alert=")) ?? "";
  const request = (age: number) => {
    const req = join(appDir, "manual", "requests");
    mkdirSync(req, { recursive: true });
    writeFileSync(join(req, `fetch.${NOW - age}-0123456789abcdef0123456789abcdef`), "");
  };
  const freshDaily = () => {
    const f = join(appDir, "last-daily-ok");
    writeFileSync(f, `${NOW - HOUR}\n`);
    chmodSync(f, 0o600);
  };
  const put = (f: string, ageHours: number) => {
    mkdirSync(join(f, ".."), { recursive: true });
    writeFileSync(f, `${NOW - ageHours * HOUR}\n`);
    chmodSync(f, 0o600);
  };
  const pullFresh = () => put(join(dir, "pull", "last-pull"), 1);
  const mp = (en: string) => ({ STUB_EPOCH: String(NOW), STUB_MP_ENABLED: en, STUB_MP_ACTIVE: "active", STUB_MP_RESULT: "success" });

  it("enabled and active with a request 1900 s old: manual-path alarm, line unchanged", () => {
    freshDaily();
    request(1900);
    const r = wrap(["check"], mp("enabled"));
    expect(r.out).toContain("run: mode=check manual_path=enabled active=active result=success orphan=yes\n");
    expect(reasons(r)).toContain("manual-path");
  });

  it("enabled and active with a request 120 s old: orphan=yes printed, no alarm", () => {
    freshDaily();
    request(120);
    const r = wrap(["check"], mp("enabled"));
    expect(r.out).toContain("orphan=yes\n");
    expect(reasons(r)).not.toContain("manual-path");
  });

  it("empty is-enabled answer for the manual path: systemctl-unknown once, not manual-path", () => {
    freshDaily();
    const r = wrap(["check"], { STUB_EPOCH: String(NOW), STUB_MP_ENABLED: "" });
    expect(reasons(r).filter((t) => t === "systemctl-unknown")).toHaveLength(1);
    expect(reasons(r)).not.toContain("manual-path");
  });

  it("empty is-enabled answer for the backup timer in check: systemctl-unknown, no backup-after-setup", () => {
    freshDaily();
    put(join(appDir, "last-backup-ok"), 1);
    const r = wrap(["check"], { STUB_EPOCH: String(NOW), STUB_BACKUP_ENABLED: "" });
    expect(reasons(r)).toContain("systemctl-unknown");
    expect(reasons(r)).not.toContain("backup-after-setup");
  });

  it("two empty answers in one check name systemctl-unknown once", () => {
    freshDaily();
    const r = wrap(["check"], { STUB_EPOCH: String(NOW), STUB_BACKUP_ENABLED: "", STUB_MP_ENABLED: "" });
    expect(reasons(r).filter((t) => t === "systemctl-unknown")).toHaveLength(1);
  });

  it("empty backup answer in daily: advisory systemctl-unknown, stamp written, exit 2", () => {
    const r = wrap(["daily"], { STUB_EPOCH: String(NOW), STUB_BACKUP_ENABLED: "" });
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=systemctl-unknown");
    expect(r.code).toBe(2);
    expect(existsSync(join(appDir, "last-daily-ok"))).toBe(true);
  });

  it("backup timer enabled, last-backup-ok 31 h: advisory backup-stamp, stamp written", () => {
    pullFresh();
    put(join(appDir, "last-backup-ok"), 31);
    const r = wrap(["daily"], { STUB_EPOCH: String(NOW), STUB_BACKUP_ENABLED: "enabled" });
    expect(r.out).toContain("run: mode=daily backup_ok=31h stale\n");
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=backup-stamp");
    expect(existsSync(join(appDir, "last-daily-ok"))).toBe(true);
  });

  it("backup timer enabled, last-backup-ok 2 h: backup_ok=2h and nothing else", () => {
    pullFresh();
    put(join(appDir, "last-backup-ok"), 2);
    const r = wrap(["daily"], { STUB_EPOCH: String(NOW), STUB_BACKUP_ENABLED: "enabled" });
    expect(r.out).toContain("run: mode=daily backup_ok=2h\n");
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
  });

  it("backup timer disabled: no backup_ok line", () => {
    const r = wrap(["daily"], { STUB_EPOCH: String(NOW), STUB_BACKUP_ENABLED: "disabled" });
    expect(r.out).not.toContain("backup_ok");
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
  });

  it("the advisory set of the script holds the new tokens", () => {
    const sh = readFileSync(join(__dirname, "ai-digest-run.sh"), "utf8");
    const m = /only_advisory_reasons\(\) \{[\s\S]*?case "\$r" in\n\s*([^)]*)\)/.exec(sh);
    const set = m![1].split("|").map((t) => t.trim()).sort();
    expect(set).toEqual([...ADVISORY_REASONS].sort());
    expect(ADVISORY_REASONS).toContain("systemctl-unknown");
    expect(ADVISORY_REASONS).toContain("backup-stamp");
  });
});

describe("ai-digest-run portal error counter (OB-232)", () => {
  const fullLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily portal_errors=")) ?? "";
  // the five leading fields (unchanged since OB-232); the new fields follow them
  const counterLine = (r: ReturnType<typeof wrap>) => fullLine(r).replace(/ faults=.*$/, "");
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily alert=")) ?? "";
  const REQ = "portal: request_error route=action path=/settings digest=123 tag=3fa1c2d4e5b6 | TypeError";
  const OLD_REQ = "portal: request_error route=action path=/settings digest=123 | TypeError";
  const OWNER = "portal: client_error kind=window_error route=/settings name=Error digest=none caller=owner tag=3fa1c2d4e5b6 build=same";
  const ANON = "portal: client_error kind=window_error route=/settings name=Error digest=none caller=anon";
  const SKEW = "portal: client_error kind=action_skew route=/settings name=Error digest=none caller=owner tag=3fa1c2d4e5b6 build=0b9e7d6c5a43";
  const CAPPED = "portal: client_error=capped caller=owner";
  const THUMB = "portal: client_error kind=thumb route=/items name=Error digest=none caller=owner reason=all_failed tag=3fa1c2d4e5b6 build=same";
  const j = (...lines: string[]) => ({ STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_JOURNAL: lines.join("\\n") + "\\n" });
  const rep = (line: string, n: number) => Array.from({ length: n }, () => line);

  it("portal unit not enabled: no counter line and no journal read", () => {
    const r = wrap(["daily"], { STUB_PORTAL_ENABLED: "disabled", STUB_PORTAL_JOURNAL: REQ });
    expect(counterLine(r)).toBe("");
    expect(r.log).not.toContain("JOURNALCTL -t ai-digest-portal");
  });

  it("no lines: all zeros, no reason", () => {
    const r = wrap(["daily"], j());
    expect(counterLine(r)).toBe("run: mode=daily portal_errors=0 client_owner=0 skew=0 capped=0 thumb=0");
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
  });

  it("request_error 2 stays quiet, 3 (also old-image lines without tag=) raises advisory portal-errors", () => {
    const two = wrap(["daily"], j(...rep(REQ, 2)));
    expect(counterLine(two)).toBe("run: mode=daily portal_errors=2 client_owner=0 skew=0 capped=0 thumb=0");
    expect(alertLine(two)).toBe("run: mode=daily alert=no");
    const three = wrap(["daily"], j(REQ, OLD_REQ, REQ));
    expect(counterLine(three)).toContain("portal_errors=3 ");
    expect(alertLine(three)).toBe("run: mode=daily alert=yes reasons=portal-errors");
    expect(three.code).toBe(2);
  });

  it("owner client_error 4 quiet, 5 alarms; skew lines are not in client_owner", () => {
    const four = wrap(["daily"], j(...rep(OWNER, 4), ...rep(SKEW, 2)));
    expect(counterLine(four)).toBe("run: mode=daily portal_errors=0 client_owner=4 skew=2 capped=0 thumb=0");
    expect(alertLine(four)).toBe("run: mode=daily alert=no");
    const five = wrap(["daily"], j(...rep(OWNER, 5)));
    expect(alertLine(five)).toBe("run: mode=daily alert=yes reasons=portal-errors");
  });

  it("owner thumb lines are excluded from client_owner and printed as thumb=<n>, with no reason", () => {
    const r = wrap(["daily"], j(...rep(THUMB, 6)));
    expect(counterLine(r)).toBe("run: mode=daily portal_errors=0 client_owner=0 skew=0 capped=0 thumb=6");
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
    const mixed = wrap(["daily"], j(...rep(THUMB, 6), ...rep(OWNER, 4)));
    expect(counterLine(mixed)).toBe("run: mode=daily portal_errors=0 client_owner=4 skew=0 capped=0 thumb=6");
    expect(alertLine(mixed)).toBe("run: mode=daily alert=no");
  });

  it("anon lines are never counted, however many", () => {
    const r = wrap(["daily"], j(...rep(ANON, 40), "portal: client_error=capped caller=anon"));
    expect(counterLine(r)).toBe("run: mode=daily portal_errors=0 client_owner=0 skew=0 capped=0 thumb=0");
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
  });

  it("3 owner action_skew alarm; one owner capped alarms", () => {
    const skew = wrap(["daily"], j(...rep(SKEW, 3)));
    expect(counterLine(skew)).toBe("run: mode=daily portal_errors=0 client_owner=0 skew=3 capped=0 thumb=0");
    expect(alertLine(skew)).toContain("reasons=portal-errors");
    const cap = wrap(["daily"], j(CAPPED));
    expect(counterLine(cap)).toBe("run: mode=daily portal_errors=0 client_owner=0 skew=0 capped=1 thumb=0");
    expect(alertLine(cap)).toContain("reasons=portal-errors");
  });

  it("a failing or timed-out read prints unknown, adds no reason, keeps exit and stamp", () => {
    for (const code of ["1", "124"]) {
      const r = wrap(["daily"], { STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_JOURNAL_EXIT: code });
      expect(counterLine(r), `exit ${code}`).toBe("run: mode=daily portal_errors=unknown");
      expect(alertLine(r)).toBe("run: mode=daily alert=no");
      expect(r.code).toBe(0);
      expect(existsSync(join(appDir, "last-daily-ok"))).toBe(true);
      rmSync(join(appDir, "last-daily-ok"), { force: true });
    }
  });

  it("portal-errors alone is advisory: the daily stamp is written", () => {
    const r = wrap(["daily"], j(CAPPED));
    expect(r.code).toBe(2);
    expect(existsSync(join(appDir, "last-daily-ok"))).toBe(true);
  });

  it("the advisory set of the script equals ADVISORY_REASONS (portal-errors included)", () => {
    const sh = readFileSync(join(__dirname, "ai-digest-run.sh"), "utf8");
    const m = /only_advisory_reasons\(\) \{[\s\S]*?case "\$r" in\n\s*([^)]*)\)/.exec(sh);
    expect(m![1].split("|").map((t) => t.trim()).sort()).toEqual([...ADVISORY_REASONS].sort());
    expect(ADVISORY_REASONS).toContain("portal-errors");
  });

  it("the counter line holds integers only", () => {
    const r = wrap(["daily"], j(REQ, OWNER, SKEW, CAPPED, "portal: request_error route=x path=/a digest=1 | Error SECRETWORD"));
    expect(fullLine(r)).toMatch(/^run: mode=daily portal_errors=\d+ client_owner=\d+ skew=\d+ capped=\d+ thumb=\d+ faults=\d+ anon_errors=\d+ refused=\d+ restarts=\d+ oom=\d+ starts=\d+ dropped=\d+ door_failed=\d+ origin_mismatch=\d+$/);
  });

  describe("portal-error-counting p3: faults, repeats, anon, restarts", () => {
    const CHAT = "portal: chat_turn=error reason=error | TypeError";
    const tail = (r: ReturnType<typeof wrap>) => fullLine(r).replace(/^.* thumb=\d+ /, "");
    it("two chat_turn=error lines, one with suppressed=2, count 4 and raise portal-errors", () => {
      const r = wrap(["daily"], j(CHAT, CHAT + " suppressed=2"));
      expect(tail(r)).toBe("faults=4 anon_errors=0 refused=0 restarts=0 oom=0 starts=0 dropped=0 door_failed=0 origin_mismatch=0");
      expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=portal-errors");
    });
    it("a repeats=3 request_error line alone counts 3", () => {
      const r = wrap(["daily"], j("portal: request_error route=action path=/s digest=1 | TypeError repeats=3"));
      expect(counterLine(r)).toContain("portal_errors=3 ");
      expect(alertLine(r)).toContain("reasons=portal-errors");
    });
    it("anon request_error lines move to anon_errors and do not alarm below 5", () => {
      const anon = "portal: request_error route=action path=/s digest=1 tag=3fa1c2d4e5b6 caller=anon | TypeError";
      const r = wrap(["daily"], j(...rep(anon, 4)));
      expect(fullLine(r)).toContain("portal_errors=0 ");
      expect(tail(r)).toBe("faults=0 anon_errors=4 refused=0 restarts=0 oom=0 starts=0 dropped=0 door_failed=0 origin_mismatch=0");
      expect(alertLine(r)).toBe("run: mode=daily alert=no");
    });
    it("stopped exit=137 oom=true counts a restart and an oom kill; exit=143 and 0 and 130 do not restart", () => {
      const r = wrap(["daily"], j("portal: stopped exit=137 oom=true health_streak=0 result=x"));
      expect(tail(r)).toBe("faults=0 anon_errors=0 refused=0 restarts=1 oom=1 starts=0 dropped=0 door_failed=0 origin_mismatch=0");
      expect(alertLine(r)).toContain("reasons=portal-errors");
      const q = wrap(["daily"], j("portal: stopped exit=143 oom=false health_streak=0 result=x", "portal: stopped exit=0 oom=false health_streak=0 result=x", "portal: stopped exit=130 oom=false health_streak=0 result=x"));
      expect(tail(q)).toBe("faults=0 anon_errors=0 refused=0 restarts=0 oom=0 starts=0 dropped=0 door_failed=0 origin_mismatch=0");
      expect(alertLine(q)).toBe("run: mode=daily alert=no");
    });
    it("planted journal numbers never abort the daily run: a leading zero adds base 10, an expression or 7+ digits is not summed", () => {
      const r = wrap(
        ["daily"],
        j(
          CHAT + " suppressed=08",
          CHAT + " suppressed=1234567",
          "portal: client_error=dropped caller=owner dropped=1 dropped=a[$(id)]",
          "portal: client_error=dropped caller=owner dropped=09",
        ),
      );
      expect(tail(r)).toBe("faults=10 anon_errors=0 refused=0 restarts=0 oom=0 starts=0 dropped=10 door_failed=0 origin_mismatch=0");
      expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=portal-errors");
    });
    it("starts and owner dropped are informational", () => {
      const r = wrap(["daily"], j("portal: start tag=3fa1c2d4e5b6 manual=mounted", "portal: start tag=3fa1c2d4e5b6 manual=mounted", "portal: client_error=dropped caller=owner dropped=7", "portal: client_error=dropped caller=anon dropped=9"));
      expect(tail(r)).toBe("faults=0 anon_errors=0 refused=0 restarts=0 oom=0 starts=2 dropped=7 door_failed=0 origin_mismatch=0");
      expect(alertLine(r)).toBe("run: mode=daily alert=no");
    });
    it("newsletter-door: one failed unsubscribe is door_failed=1, the portal-errors advisory, it is also one fault, below that threshold (OB-345)", () => {
      const r = wrap(["daily"], j("portal: newsletter_unsubscribe=failed"));
      expect(fullLine(r)).toBe("run: mode=daily portal_errors=0 client_owner=0 skew=0 capped=0 thumb=0 faults=1 anon_errors=0 refused=0 restarts=0 oom=0 starts=0 dropped=0 door_failed=1 origin_mismatch=0");
      expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=portal-errors");
    });
    it("door_failed counts the dedup's suppressed repeats and never a confirm or unknown line", () => {
      const u = "portal: newsletter_unsubscribe=failed reason=no_root";
      expect(tail(wrap(["daily"], j(u, u + " suppressed=2")))).toContain("dropped=0 door_failed=4 origin_mismatch=0");
      const q = wrap(["daily"], j("portal: newsletter_unsubscribe=unknown reason=no_store", "portal: newsletter_confirm=busy", "portal: newsletter_confirm=failed"));
      expect(tail(q)).toContain("door_failed=0 ");
      expect(alertLine(q)).toBe("run: mode=daily alert=no");
    });
    it("a busy unsubscribe, an uncertain and a failed tester request each alone are door_failed=1 and raise portal-errors", () => {
      for (const line of ["portal: newsletter_unsubscribe=busy", "portal: tester_request=uncertain", "portal: tester_request=failed smtp=451 stage=data | Error EENVELOPE"]) {
        const r = wrap(["daily"], j(line));
        expect(tail(r), line).toContain("door_failed=1 origin_mismatch=0");
        expect(alertLine(r), line).toBe("run: mode=daily alert=yes reasons=portal-errors");
      }
    });
    it("origin_mismatch counts cause=mismatch on the two public forms only (OB-430); 1 and 2 alone do not alarm, 3 do", () => {
      const MM = [
        "portal: newsletter_signup=refused reason=origin cause=mismatch",
        "portal: tester_request=refused reason=origin cause=mismatch",
        "portal: newsletter_signup=refused reason=origin cause=mismatch",
        "portal: tester_request=refused reason=origin cause=mismatch",
      ];
      const link = wrap(["daily"], j("portal: newsletter_confirm=refused reason=origin cause=mismatch", "portal: newsletter_unsubscribe=refused reason=origin cause=mismatch via=one_click", "portal: newsletter_unsubscribe=refused reason=origin cause=mismatch via=page"));
      expect(tail(link)).toContain("origin_mismatch=0");
      expect(alertLine(link)).toBe("run: mode=daily alert=no");
      for (const n of [1, 2]) {
        const r = wrap(["daily"], j(...MM.slice(0, n)));
        expect(fullLine(r), String(n)).toBe(`run: mode=daily portal_errors=0 client_owner=0 skew=0 capped=0 thumb=0 faults=0 anon_errors=0 refused=0 restarts=0 oom=0 starts=0 dropped=0 door_failed=0 origin_mismatch=${n}`);
        expect(alertLine(r), String(n)).toBe("run: mode=daily alert=no");
      }
      for (const trio of [MM.slice(0, 3), MM.slice(1, 4)]) {
        const r = wrap(["daily"], j(...trio));
        expect(tail(r)).toContain("origin_mismatch=3");
        expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=portal-errors");
      }
      const q = wrap(["daily"], j("portal: newsletter_signup=refused reason=origin cause=absent", "portal: tester_request=refused reason=origin cause=null", "portal: tester_request=refused reason=origin", "portal: newsletter_confirm=refused reason=origin cause=absent", "portal: newsletter_unsubscribe=refused reason=origin"));
      expect(tail(q)).toContain("origin_mismatch=0");
      expect(alertLine(q)).toBe("run: mode=daily alert=no");
    });
    it("the unknown read still prints exactly one field", () => {
      const r = wrap(["daily"], { STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_JOURNAL_EXIT: "1" });
      expect(counterLine(r)).toBe("run: mode=daily portal_errors=unknown");
    });
    it("a failed newsletter confirm is a fault (counted in faults, threshold 3), not a door_failed", () => {
      const r = wrap(["daily"], j("portal: newsletter_confirm=failed", "portal: newsletter_signup=failed smtp=550 stage=mail | Error EENVELOPE"));
      expect(tail(r)).toBe("faults=2 anon_errors=0 refused=0 restarts=0 oom=0 starts=0 dropped=0 door_failed=0 origin_mismatch=0");
    });
    it("owner client_error=refused counts three to the threshold", () => {
      const ref = "portal: client_error=refused reason=bad_request cause=bad_body caller=owner";
      expect(tail(wrap(["daily"], j(...rep(ref, 2))))).toContain("refused=2 ");
      expect(alertLine(wrap(["daily"], j(...rep(ref, 3))))).toContain("reasons=portal-errors");
    });
  });

  it("the script spells the EREs of the fixtures verbatim", () => {
    const sh = readFileSync(join(__dirname, "ai-digest-run.sh"), "utf8");
    for (const re of Object.values(PORTAL_ERROR_EREs)) expect(sh).toContain(re);
  });
});

describe("ai-digest-run Phase 1 (daily-guardian): empty is never clean, stamp writes, timer lines", () => {
  const NOW = 1700000000;
  const HOUR = 3600;
  const reasons = (r: ReturnType<typeof wrap>) => /--reasons (\S+)/.exec(r.record ?? "")?.[1].split(",") ?? [];
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily alert=")) ?? "";
  const put = (f: string, ageHours: number) => {
    mkdirSync(join(f, ".."), { recursive: true });
    writeFileSync(f, `${NOW - ageHours * HOUR}\n`);
    chmodSync(f, 0o600);
  };
  const freshDaily = () => put(join(appDir, "last-daily-ok"), 1);
  const env = (extra: Record<string, string> = {}) => ({ STUB_EPOCH: String(NOW), ...extra });
  const linkedDir = (name: string) => {
    const d = join(dir, name);
    rmSync(d, { recursive: true, force: true });
    mkdirSync(d);
    return d;
  };

  describe("one systemctl reader: an empty answer is unknown", () => {
    it("check, portal unit: empty answer prints portal=unknown and systemctl-unknown, no portal verdict", () => {
      freshDaily();
      writeFileSync(join(appDir, "portal.env"), "");
      const r = wrap(["check"], env({ STUB_PORTAL_ENABLED: "" }));
      expect(r.out).toContain("run: mode=check portal=unknown\n");
      expect(reasons(r)).toContain("systemctl-unknown");
      expect(reasons(r)).not.toContain("portal");
      expect(reasons(r)).not.toContain("portal-after-setup");
    });

    it("check, daily timer: empty answer prints enabled=unknown and systemctl-unknown, no daily-timer", () => {
      freshDaily();
      const r = wrap(["check"], env({ STUB_DAILY_ENABLED: "" }));
      expect(r.out).toContain("run: mode=check timer=ai-digest-daily.timer enabled=unknown active=active\n");
      expect(reasons(r)).toContain("systemctl-unknown");
      expect(reasons(r)).not.toContain("daily-timer");
    });

    it("daily, portal unit: empty answer is the advisory systemctl-unknown, stamp still written", () => {
      const r = wrap(["daily"], env({ STUB_PORTAL_ENABLED: "" }));
      expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=systemctl-unknown");
      expect(r.code).toBe(2);
      expect(existsSync(join(appDir, "last-daily-ok"))).toBe(true);
    });

    it("daily, two empty readers (portal and backup): the token appears once", () => {
      const r = wrap(["daily"], env({ STUB_PORTAL_ENABLED: "", STUB_BACKUP_ENABLED: "" }));
      expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=systemctl-unknown");
    });
  });

  describe("stamp writes leave a trace and never follow a link", () => {
    it("a directory at settings-configured: stamp=failed line, advisory stamp-failed, last-daily-ok still written", () => {
      mkdirSync(join(appDir, "settings-configured"));
      const r = wrap(["daily"], { ...env(), STUB_EXIT_summarise: "0", STUB_OUT_summarise: `${SETTINGS_HEADERS.ok}\n` });
      expect(r.out).toContain("run: mode=daily stamp=failed name=settings-configured\n");
      expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=stamp-failed");
      expect(r.code).toBe(2);
      expect(existsSync(join(appDir, "last-daily-ok"))).toBe(true);
    });

    it("a symlink to a directory at settings-configured is replaced by a file; nothing lands in the linked directory", () => {
      const d = linkedDir("linked-settings");
      symlinkSync(d, join(appDir, "settings-configured"));
      wrap(["daily"], { ...env(), STUB_EXIT_summarise: "0", STUB_OUT_summarise: `${SETTINGS_HEADERS.ok}\n` });
      expect(lstatSync(join(appDir, "settings-configured")).isFile()).toBe(true);
      expect(readdirSync(d)).toEqual([]);
    });

    it("a symlink to a directory at last-daily-ok is replaced by a file; nothing lands in the linked directory", () => {
      const d = linkedDir("linked-daily");
      symlinkSync(d, join(appDir, "last-daily-ok"));
      const r = wrap(["daily"], env());
      expect(r.code).toBe(0);
      expect(lstatSync(join(appDir, "last-daily-ok")).isFile()).toBe(true);
      expect(readdirSync(d)).toEqual([]);
    });

    it("a symlink at last-record-failed is replaced, never written through", () => {
      const d = linkedDir("linked-record");
      symlinkSync(d, join(appDir, "last-record-failed"));
      wrap(["daily"], env({ STUB_EXIT_record_run: "2" }));
      expect(lstatSync(join(appDir, "last-record-failed")).isFile()).toBe(true);
      expect(readdirSync(d)).toEqual([]);
    });
  });

  describe("the record container is named per mode (portal-audit-fixes F3)", () => {
    it("a check run and a daily run use different container names", () => {
      freshDaily();
      const c = wrap(["check"], env());
      expect(c.log).toContain("TIMEOUT 2 docker rm -f ai-digest-run-record-check");
      expect(c.log).toContain("--name ai-digest-run-record-check ");
      const d = wrap(["daily"], env());
      expect(d.log).toContain("TIMEOUT 2 docker rm -f ai-digest-run-record-daily");
      expect(d.log).toContain("--name ai-digest-run-record-daily ");
      expect(d.log).not.toContain("ai-digest-run-record-check");
    });
  });

  describe("timer lines are run: mode=<m> timer=", () => {
    it("the wrapper has no run: timer= literal left", () => {
      const sh = readFileSync(join(__dirname, "ai-digest-run.sh"), "utf8");
      expect(sh.split("\n").filter((l) => l.includes("run: timer="))).toEqual([]);
    });
  });
});

describe("ai-digest-run Phase 2 (daily-guardian): the daily run watches the check and Friday timers", () => {
  const NOW = 1700000000;
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily alert=")) ?? "";
  const env = (extra: Record<string, string> = {}) => ({ STUB_EPOCH: String(NOW), ...extra });

  it("both guardian timers fine: both lines printed, no reason", () => {
    const r = wrap(["daily"], env());
    expect(r.out).toContain("run: mode=daily timer=ai-digest-check.timer enabled=enabled active=active\n");
    expect(r.out).toContain("run: mode=daily timer=ai-digest-friday.timer enabled=enabled active=active\n");
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
  });

  it("a disabled check timer is the advisory guardian-timer; last-daily-ok is still written", () => {
    const r = wrap(["daily"], env({ STUB_CHECK_ENABLED: "disabled" }));
    expect(r.out).toContain("run: mode=daily timer=ai-digest-check.timer enabled=disabled active=active\n");
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=guardian-timer");
    expect(r.code).toBe(2);
    expect(readFileSync(join(appDir, "last-daily-ok"), "utf8").trim()).toBe(String(NOW));
  });

  it("an inactive Friday timer is guardian-timer once, even with the check timer dead too", () => {
    const r = wrap(["daily"], env({ STUB_FRIDAY_ACTIVE: "inactive" }));
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=guardian-timer");
    const both = wrap(["daily"], env({ STUB_FRIDAY_ACTIVE: "inactive", STUB_CHECK_ENABLED: "disabled" }));
    expect(alertLine(both)).toBe("run: mode=daily alert=yes reasons=guardian-timer");
    expect(existsSync(join(appDir, "last-daily-ok"))).toBe(true);
  });

  it("empty answers are systemctl-unknown, not guardian-timer", () => {
    const r = wrap(["daily"], env({ STUB_CHECK_ENABLED: "" }));
    expect(r.out).toContain("run: mode=daily timer=ai-digest-check.timer enabled=unknown");
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=systemctl-unknown");
  });
});

describe("ai-digest-run Phase 4 (daily-guardian): unknown streaks, deploy-unknown, the check reasons line", () => {
  const NOW = 1700000000;
  const HOUR = 3600;
  const reasons = (r: ReturnType<typeof wrap>) => /--reasons (\S+)/.exec(r.record ?? "")?.[1].split(",") ?? [];
  const env = (extra: Record<string, string> = {}) => ({ STUB_EPOCH: String(NOW), ...extra });
  const streak = () => join(appDir, "portal-errors-unknown-since");
  const put = (f: string, ageHours: number) => {
    writeFileSync(f, `${NOW - ageHours * HOUR}\n`);
    chmodSync(f, 0o600);
  };
  const endLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=check alert=")) ?? "";

  describe("portal-errors-unknown-since (daily writes, check reads)", () => {
    const broken = { STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_JOURNAL_EXIT: "1" };

    it("an unreadable journal writes the stamp once; the second night keeps the first epoch", () => {
      const r = wrap(["daily"], env(broken));
      expect(r.out).toContain("run: mode=daily portal_errors=unknown\n");
      expect(readFileSync(streak(), "utf8").trim()).toBe(String(NOW));
      wrap(["daily"], { ...broken, STUB_EPOCH: String(NOW + 86400) });
      expect(readFileSync(streak(), "utf8").trim()).toBe(String(NOW));
    });

    it("a counted night removes it", () => {
      put(streak(), 30);
      wrap(["daily"], env({ STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_JOURNAL: "" }));
      expect(existsSync(streak())).toBe(false);
    });

    it("a removal that fails (a directory at the stamp) is stamp-failed, not the end of the run (impl-review F1)", () => {
      mkdirSync(streak());
      const r = wrap(["daily"], env({ STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_JOURNAL: "" }));
      expect(r.out).toContain("run: mode=daily stamp=failed name=portal-errors-unknown-since\n");
      expect(r.out).toContain("run: mode=daily alert=yes reasons=stamp-failed\n");
      expect(existsSync(join(appDir, "last-daily-ok"))).toBe(true);
    });

    it("portal not enabled: the stamp is untouched", () => {
      put(streak(), 30);
      wrap(["daily"], env({ STUB_PORTAL_ENABLED: "disabled", STUB_PORTAL_JOURNAL_EXIT: "1" }));
      expect(readFileSync(streak(), "utf8").trim()).toBe(String(NOW - 30 * HOUR));
    });

    it("check: 49 h old is stale and the reason portal-errors-unknown; 47 h is a line without a reason", () => {
      put(join(appDir, "last-daily-ok"), 1);
      put(streak(), 49);
      const stale = wrap(["check"], env());
      expect(stale.out).toContain("run: mode=check portal_errors_unknown_since=49h stale\n");
      expect(reasons(stale)).toEqual(["portal-errors-unknown"]);
      put(streak(), 47);
      const fresh = wrap(["check"], env());
      expect(fresh.out).toContain("run: mode=check portal_errors_unknown_since=47h\n");
      expect(reasons(fresh)).toEqual([]);
    });

    it("check: no stamp, no line", () => {
      put(join(appDir, "last-daily-ok"), 1);
      expect(wrap(["check"], env()).out).not.toContain("portal_errors_unknown_since");
    });
  });

  describe("deploy-unknown", () => {
    beforeEach(() => put(join(appDir, "last-daily-ok"), 1));

    it("a history with only malformed lines is deploy=unknown and the reason deploy-unknown (the parser path)", () => {
      writeFileSync(join(appDir, "deploy-history"), `100 ${SHA.slice(0, 39)}\nnot a line\n`);
      const r = wrap(["check"], env());
      expect(r.out).toContain("run: mode=check deploy=unknown\n");
      expect(reasons(r)).toEqual(["deploy-unknown"]);
      expect(r.code).toBe(1);
    });

    it("older still names older-image, not deploy-unknown", () => {
      writeFileSync(join(appDir, "deploy-history"), `100 ${OTHER_SHA}\n`);
      expect(reasons(wrap(["check"], env()))).toEqual(["older-image"]);
    });
  });

  describe("the check's end line", () => {
    beforeEach(() => put(join(appDir, "last-daily-ok"), 1));

    it("no reason: alert=no and exit 0", () => {
      const r = wrap(["check"], env());
      expect(endLine(r)).toBe("run: mode=check alert=no");
      expect(r.code).toBe(0);
      expect(r.out.indexOf("alert=no")).toBeLessThan(r.out.indexOf("run: mode=check exit=0"));
    });

    it("reasons: alert=yes reasons=<list> matching CHECK_REASONS_LINE_RE, exit >= 1", () => {
      put(join(appDir, "last-daily-ok"), 60);
      writeFileSync(join(appDir, "deploy-history"), `100 ${OTHER_SHA}\n`);
      const r = wrap(["check"], env());
      expect(endLine(r)).toBe("run: mode=check alert=yes reasons=daily-stamp,older-image");
      expect(CHECK_REASONS_LINE_RE.test(endLine(r))).toBe(true);
      expect(r.code).toBeGreaterThanOrEqual(1);
    });

    it("check-sent exit 1 with every liveness read clean: alert=yes reasons=check-sent-exit1, exit 1", () => {
      const r = wrap(["check"], env({ STUB_EXIT_check_sent: "1" }));
      expect(endLine(r)).toBe("run: mode=check alert=yes reasons=check-sent-exit1");
      expect(r.code).toBe(1);
      expect(reasons(r)).toEqual(["check-sent-exit1"]);
    });

    it("weekday 2, check-sent --previous exit 1: check-sent-previous-exit1 next to the missed: line", () => {
      const r = wrap(["check"], env({ STUB_WEEKDAY: "2", STUB_EXIT_check_sent: "1" }));
      expect(r.out).toContain("run: mode=check missed:");
      expect(endLine(r)).toBe("run: mode=check alert=yes reasons=check-sent-previous-exit1");
      expect(r.code).toBe(1);
    });

    describe("a week sent on a Tuesday whose edition rows are gone (OB-389)", () => {
      const ORPHAN = "check: week=2026-W46 sent at 2026-11-10T07:00:05Z by=week orphaned=1\n";
      it("Friday to Sunday: edition-orphaned replaces check-sent-exit1", () => {
        const r = wrap(["check"], env({ STUB_EXIT_check_sent: "1", STUB_OUT_check_sent: ORPHAN }));
        expect(endLine(r)).toBe("run: mode=check alert=yes reasons=edition-orphaned");
        expect(r.code).toBe(1);
      });
      it("Monday to Thursday: previous=orphaned replaces the missed line and the exit reason", () => {
        const r = wrap(["check"], env({ STUB_WEEKDAY: "2", STUB_EXIT_check_sent: "1", STUB_OUT_check_sent: ORPHAN }));
        expect(r.out).toContain("run: mode=check previous=orphaned\n");
        expect(r.out).not.toContain("run: mode=check missed:");
        expect(endLine(r)).toBe("run: mode=check alert=yes reasons=edition-orphaned");
      });
      it("a plain exit 1 without the orphan suffix keeps today's reason", () => {
        const r = wrap(["check"], env({ STUB_EXIT_check_sent: "1", STUB_OUT_check_sent: "check: week=2026-W46 built, not sent\n" }));
        expect(endLine(r)).toBe("run: mode=check alert=yes reasons=check-sent-exit1");
      });
      it("the real check line of the engine matches CHECK_ORPHANED_ERE", () => {
        expect(new RegExp(CHECK_ORPHANED_ERE).test(ORPHAN.trim())).toBe(true);
        expect(readFileSync(WRAPPER, "utf8")).toContain(CHECK_ORPHANED_ERE);
      });
    });

    describe("the newsletter check (OB-426)", () => {
      const LINE = (result: string, extra = "") => `newsletter: check edition=2026-W49-5 confirmed=2 rows=${result === "ok" ? 2 : 0} result=${result}${extra}\n`;
      const nl = (out: string, exit: string) => wrap(["check"], env({ STUB_OUT_newsletter: out, STUB_EXIT_newsletter: exit }));

      it("missing: the check line, the reason newsletter-missing, exit >= 1", () => {
        const r = nl(LINE("missing"), "1");
        expect(r.out).toContain("run: mode=check newsletter_check=missing\n");
        expect(endLine(r)).toBe("run: mode=check alert=yes reasons=newsletter-missing");
        expect(r.code).toBeGreaterThanOrEqual(1);
      });

      it("partial: the check line, the reason newsletter-partial, exit >= 1 (OB-434)", () => {
        for (const reason of ["left", "started"]) {
          const r = nl(LINE("partial", ` reason=${reason}`), "1");
          expect(r.out).toContain("run: mode=check newsletter_check=partial\n");
          expect(endLine(r)).toBe("run: mode=check alert=yes reasons=newsletter-partial");
          expect(r.code).toBeGreaterThanOrEqual(1);
        }
      });

      it.each([
        ["ok", LINE("ok"), "0"],
        ["skipped", "newsletter: check edition=none confirmed=0 rows=0 result=skipped reason=no_edition\n", "0"],
        ["predates", "usage: newsletter counts | remove <address> | prune | send\n", "2"],
        ["busy", "newsletter: check store=busy db=newsletter | SQLITE_BUSY\n", "2"],
        ["unavailable", "newsletter: check store=unavailable db=editions | SQLITE_NOTADB\n", "2"],
        ["unknown", "", "124"],
        ["unknown", "garbage\n", "0"],
      ])("%s: no reason, the step's exit never reaches the check's alarm or exit", (word, out, exit) => {
        const r = nl(out, exit);
        expect(r.out).toContain(`run: mode=check newsletter_check=${word}\n`);
        expect(endLine(r)).toBe("run: mode=check alert=no");
        expect(r.code).toBe(0);
        expect(r.out).toContain("run: mode=check exit=0");
      });

      it("the previous-previous image's usage text (no send) is predates too", () => {
        const r = nl(`${NEWSLETTER_USAGE_PREDATES}\n`, "2");
        expect(r.out).toContain("run: mode=check newsletter_check=predates\n");
        expect(endLine(r)).toBe("run: mode=check alert=no");
      });

      it("is called without an env file, and next to another reason it adds nothing", () => {
        const r = nl(LINE("ok"), "0");
        const line = r.runs.find((l) => l.includes(" --name ai-digest-run-newsletter-check "));
        expect(line).toContain(`${IMAGE}:${SHA} newsletter check`);
        expect(line).not.toContain("--env-file");
        put(join(appDir, "last-daily-ok"), 60);
        expect(endLine(nl(LINE("ok"), "0"))).toBe("run: mode=check alert=yes reasons=daily-stamp");
      });

      it("the wrapper's EREs equal the fixtures and the engine's lines match them", () => {
        const sh = readFileSync(WRAPPER, "utf8");
        expect(sh).toContain(`NEWSLETTER_CHECK_ERE='${NEWSLETTER_CHECK_ERE}'`);
        expect(sh).toContain(`NEWSLETTER_CHECK_PREDATES_ERE='${NEWSLETTER_CHECK_PREDATES_ERE}'`);
        expect(new RegExp(NEWSLETTER_CHECK_ERE).test(LINE("missing").trim())).toBe(true);
        expect(new RegExp(NEWSLETTER_CHECK_ERE).test(LINE("partial", " reason=left").trim())).toBe(true);
        expect(new RegExp(NEWSLETTER_CHECK_ERE).test(LINE("partial", " reason=started").trim())).toBe(true);
        expect(new RegExp(NEWSLETTER_CHECK_ERE).test(NEWSLETTER_SEND_COUNTS_SAMPLE)).toBe(false);
      });
    });

    it("lock busy: no reasons line", () => {
      const r = wrap(["check"], env({ STUB_FLOCK_EXIT: "1" }));
      expect(r.code).toBe(3);
      expect(r.out).not.toContain("run: mode=check alert=");
    });
  });
});

const NEWSLETTER_SEND_COUNTS_SAMPLE = "newsletter: send edition=2026-W49-5 subscribers=2 sent=2 rejected=0 uncertain=0 held=0 gone=0 left=0";

describe("ai-digest-run: summarise-failure-visibility reasons (verdict-skew, summarise-exhausted, digest-skipped)", () => {
  const NOW = 1700000000;
  const stampFile = () => join(appDir, "last-daily-ok");
  const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily alert=")) ?? "";
  const reasonsOf = (r: ReturnType<typeof wrap>) => {
    const a = ((r.record as string) ?? "").split(`${IMAGE}:${SHA} `)[1]?.split(" ") ?? [];
    const i = a.indexOf("--reasons");
    return i < 0 ? "" : a[i + 1];
  };
  const HEAD = "summarise: 3 videos waiting no_transcript=0 exhausted=0 posts_waiting=0 posts_exhausted=0 model=m prompt=image/abcd1234 post_prompt=image/abcd1234 settings=ok";
  const summary = (w: number, k: number, s: number, over = "ok=3 failed=0 exhausted=0") =>
    `summarise: ${over} uncounted=0 posts_deferred=0 watch=0 skim=0 skip=3 post_watch=0 post_skim=0 post_skip=0 recent_watch=${w} recent_skim=${k} recent_skip=${s} tokens=- cost_usd=- usage=ok`;
  const night = (exit: string, out: string) => ({ STUB_EPOCH: String(NOW), STUB_EXIT_summarise: exit, STUB_OUT_summarise: out });
  beforeEach(() => {
    const f = join(appDir, "last-backup-ok");
    writeFileSync(f, `${NOW - 3600}\n`);
    chmodSync(f, 0o600);
  });

  it("nine skips in the window with exit 0: verdict-skew, advisory exit 2, stamp still written", () => {
    const r = wrap(["daily"], night("0", `${HEAD}\n${summary(0, 0, 9)}\n`));
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=verdict-skew");
    expect(r.code).toBe(2);
    expect(existsSync(stampFile())).toBe(true);
    expect(reasonsOf(r)).toBe("verdict-skew");
  });

  it.each([
    ["total 7 is under the minimum", summary(0, 0, 7)],
    ["a single watch breaks the skew", summary(1, 0, 10)],
    ["a mixed window", summary(3, 4, 5)],
    ["an unreadable window (-)", summary(0, 0, 0).replace("recent_watch=0 recent_skim=0 recent_skip=0", "recent_watch=- recent_skim=- recent_skip=-")],
    ["an old image's line (no recent_ words)", "summarise: ok=3 failed=0 exhausted=0 uncounted=0 posts_deferred=0 tokens=- cost_usd=- usage=ok"],
  ])("%s: no reason", (_n, line) => {
    const r = wrap(["daily"], night("0", `${HEAD}\n${line}\n`));
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
    expect(r.code).toBe(0);
  });

  it("a skewed window on a failing run (exit 1, stopped) adds verdict-skew beside summarise-stopped", () => {
    const r = wrap(["daily"], night("1", `${HEAD}\nstopped: 3 summaries failed in a row not_tried=1\n${summary(0, 0, 9)}\n`));
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=verdict-skew,summarise-stopped");
    expect(existsSync(stampFile())).toBe(false);
  });

  it("the summary line says exhausted=1 (exit 1): summarise-exhausted, advisory, stamp written, exit 2", () => {
    const r = wrap(["daily"], night("1", `${HEAD}\nvideo=a exhausted failures=3\n${summary(2, 3, 4, "ok=2 failed=1 exhausted=1")}\n`));
    expect(alertLine(r)).toBe("run: mode=daily alert=yes reasons=summarise-exhausted");
    expect(r.code).toBe(2);
    expect(existsSync(stampFile())).toBe(true);
  });

  it("a header with exhausted=40 and a summary with exhausted=0 is quiet", () => {
    const head = HEAD.replace("exhausted=0", "exhausted=40");
    const r = wrap(["daily"], night("0", `${head}\n${summary(2, 3, 4)}\n`));
    expect(alertLine(r)).toBe("run: mode=daily alert=no");
  });

  it("friday: a skipped item on the build-digest line records digest-skipped, raises the exit, send still runs", () => {
    const line = "build-digest: week=2026-W47 file=digest/2026-W47.md added=2 listed=3 watch=1 skim=1 skip=0 no_transcript=0 held=0 skipped=1 posts=0 post_watch=0 post_skim=0 post_skip=0 unreadable=0 auto_pick=0 sources_failing=0";
    const r = wrap(["friday"], { STUB_EXIT_build_digest: "1", STUB_OUT_build_digest: `item=x skipped reason=at json: bad\n${line}\nheld: oldest=-\n` });
    expect(reasonsOf(r)).toBe("digest-skipped");
    expect(r.out).toContain("run: mode=friday alert=yes reasons=digest-skipped");
    expect(r.out).toContain("step=send exit=");
  });

  it("friday: an edition build line with skipped=1 records digest-skipped (two-weekly-editions seam)", () => {
    expect(new RegExp(BUILD_SKIPPED_ERE).test(EDITION_BUILD_SKIPPED_LINE)).toBe(true);
    const r = wrap(["friday"], { STUB_EXIT_build_digest: "1", STUB_OUT_build_digest: `${EDITION_BUILD_SKIPPED_LINE}\nheld: oldest=-\n` });
    expect(reasonsOf(r)).toBe("digest-skipped");
  });

  it("friday: skipped=0 is quiet", () => {
    const line = "build-digest: week=2026-W47 file=digest/2026-W47.md added=2 listed=3 watch=1 skim=1 skip=0 no_transcript=0 held=0 skipped=0 posts=0 post_watch=0 post_skim=0 post_skip=0 unreadable=0 auto_pick=0 sources_failing=0";
    const r = wrap(["friday"], { STUB_OUT_build_digest: `${line}\n` });
    expect(reasonsOf(r)).toBe("");
  });

  it("the script spells the three fixture EREs verbatim and the advisory set equals ADVISORY_REASONS", () => {
    const sh = readFileSync(WRAPPER, "utf8");
    expect(sh).toContain(SUMMARISE_VERDICT_WINDOW_ERE);
    expect(sh).toContain(SUMMARISE_EXHAUSTED_ERE);
    expect(sh).toContain(BUILD_SKIPPED_ERE);
    expect(sh).toMatch(/VERDICT_SKEW_MIN=8\n/);
    const m = /only_advisory_reasons\(\) \{[\s\S]*?case "\$r" in\n\s*([^)]*)\)/.exec(sh);
    expect(m![1].split("|").map((t) => t.trim()).sort()).toEqual([...ADVISORY_REASONS].sort());
    for (const t of ["verdict-skew", "summarise-exhausted"]) expect(ADVISORY_REASONS).toContain(t);
    expect(ADVISORY_REASONS).not.toContain("digest-skipped");
  });
});

describe("ai-digest-run tuesday (two-weekly-editions, phase 3)", () => {
  const NOW = 1700000000;
  const base = { STUB_EPOCH: String(NOW) };
  const recordArgv = (r: ReturnType<typeof wrap>) => (r.record as string).split(`${IMAGE}:${SHA} `)[1].split(" ");
  const flagValues = (a: string[], flag: string) => a.flatMap((x, i) => (x === flag ? [a[i + 1]] : []));
  const outLines = (r: ReturnType<typeof wrap>) => r.out.split("\n").filter(Boolean);
  const reasonsOf = (r: ReturnType<typeof wrap>) =>
    (r.out.split("\n").find((l) => l.startsWith("run: mode=check alert=yes reasons=")) ?? "").replace(/^.*reasons=/, "").split(",").filter(Boolean);
  const freshDaily = () => {
    const f = join(appDir, "last-daily-ok");
    writeFileSync(f, `${NOW - 3600}\n`);
    chmodSync(f, 0o600);
  };

  it("runs build-digest --tuesday then send --tuesday on Tuesday to Thursday, under the long lock", () => {
    for (const wd of ["2", "3", "4"]) {
      const r = wrap(["tuesday"], { ...base, STUB_WEEKDAY: wd });
      expect(r.code, wd).toBe(0);
      expect(r.steps, wd).toEqual(["build-digest", "send"]);
      expect(runFor(r, "build-digest")).toMatch(new RegExp(`${IMAGE}:${SHA} build-digest --tuesday$`));
      expect(runFor(r, "send")).toMatch(new RegExp(`${IMAGE}:${SHA} send --tuesday$`));
      expect(r.log).toContain("FLOCK -w 4800");
      expect(r.out).toContain(`run: mode=tuesday app_tag=${SHA} start`);
      expect(r.out).toContain("run: mode=tuesday alert=no");
    }
  });

  it("refuses Monday and Friday to Sunday with the Tuesday slot text, no docker call, exit 1", () => {
    for (const wd of ["1", "5", "6", "7"]) {
      const r = wrap(["tuesday"], { ...base, STUB_WEEKDAY: wd });
      expect(r.code, wd).toBe(1);
      expect(r.out, wd).toContain(`run: mode=tuesday missed: started on weekday ${wd} after the Tuesday slot;`);
      expect(r.log, wd).not.toContain("DOCKER");
    }
  });

  it("the Friday run keeps its gate and its lines: no flag, Tuesday to Thursday refused with the Friday text", () => {
    const r = wrap(["friday"], { ...base, STUB_WEEKDAY: "5" });
    expect(runFor(r, "build-digest")).toMatch(new RegExp(`${IMAGE}:${SHA} build-digest$`));
    expect(runFor(r, "send")).toMatch(new RegExp(`${IMAGE}:${SHA} send$`));
    const m = wrap(["friday"], { ...base, STUB_WEEKDAY: "2" });
    expect(m.out).toContain("run: mode=friday missed: started on weekday 2 after the Friday slot;");
  });

  it("build exit 2 skips send and exits 2, with the Tuesday word in the skip line", () => {
    const r = wrap(["tuesday"], { ...base, STUB_WEEKDAY: "2", STUB_EXIT_build_digest: "2" });
    expect(r.steps).toEqual(["build-digest"]);
    expect(r.code).toBe(2);
    expect(r.out).toContain("run: mode=tuesday step=send skipped (build-digest exit 2)");
  });

  it("friday_alerts fires for a Tuesday run: recipients-rejected, digest-skipped and the store fault line carry the mode", () => {
    const send = [
      "send: recipients=env count=1 store=unreadable | SqliteError SQLITE_NOTADB",
      "send: week=2026-W49 sent edition=2026-W49-2 message_id=<x> response=\"250 ok\" rejected=1",
    ].join("\n");
    const r = wrap(["tuesday"], { ...base, STUB_WEEKDAY: "2", STUB_OUT_send: send });
    const alert = r.out.split("\n").find((l) => l.startsWith("run: mode=tuesday alert=")) ?? "";
    expect(alert).toContain("recipients-store");
    expect(alert).toContain("recipients-rejected");
    expect(r.out).toContain("run: mode=tuesday store_fault=SQLITE_NOTADB");
    expect(r.out).not.toContain("run: mode=friday store_fault=");
    expect(r.code).toBe(1);
  });

  it("the record is a friday-mode row (runs.db has no tuesday value), its container is named for the Tuesday run", () => {
    const r = wrap(["tuesday"], { ...base, STUB_WEEKDAY: "3" });
    expect(r.record).toContain("--name ai-digest-run-record-tuesday");
    const a = recordArgv(r);
    expect(flagValues(a, "--mode")).toEqual(["friday"]);
    expect(flagValues(a, "--step").map((x) => x.replace(/:\d+$/, ""))).toEqual(["build-digest:0", "send:0"]);
    expect(outLines(r).slice(-2)).toEqual(["run: mode=tuesday record=ok", "run: mode=tuesday exit=0"]);
  });

  it("the alert unit accepts ai-digest-tuesday.service and mails for it", () => {
    const r = wrap(["alert", "ai-digest-tuesday.service"], { MONITOR_INVOCATION_ID: "a1b2c3d4e5f60718293a4b5c6d7e8f90" });
    expect(r.code).toBe(0);
    expect(runFor(r, "notify-failure")).toContain("--unit ai-digest-tuesday.service");
  });

  it("usage names tuesday; an unknown mode and an extra argument are refused", () => {
    expect(wrap([]).err).toContain("daily | friday | tuesday | check");
    expect(wrap(["tuesday", "x"]).code).toBe(2);
  });

  describe("check", () => {
    it("Tuesday to Thursday with the timer enabled asks check-sent --tuesday and prints the Tuesday timer line", () => {
      freshDaily();
      for (const wd of ["2", "3", "4"]) {
        const r = wrap(["check"], { ...base, STUB_WEEKDAY: wd, STUB_TUESDAY_ENABLED: "enabled" });
        expect(r.code, wd).toBe(0);
        expect(r.runs.some((l) => l.includes("ai-digest-run-check-sent-tuesday") && / check-sent --tuesday$/.test(l)), wd).toBe(true);
        expect(r.runs.some((l) => l.includes("--previous")), wd).toBe(false);
        expect(r.out).toContain("run: mode=check timer=ai-digest-tuesday.timer enabled=enabled active=active\n");
        expect(r.out).not.toContain("previous=sent");
      }
    });

    it("Tuesday to Thursday with the timer off asks --previous exactly as before and prints no Tuesday line", () => {
      freshDaily();
      const r = wrap(["check"], { ...base, STUB_WEEKDAY: "2" });
      expect(r.code).toBe(0);
      expect(r.out).toContain("run: mode=check previous=sent\n");
      expect(r.runs.some((l) => l.includes("ai-digest-run-check-sent-previous") && / check-sent --previous$/.test(l))).toBe(true);
      expect(r.out).not.toContain("ai-digest-tuesday.timer");
      expect(r.out).not.toContain("tuesday");
    });

    it("Monday asks --previous and Friday to Sunday no flag, even with the timer enabled", () => {
      freshDaily();
      const mon = wrap(["check"], { ...base, STUB_WEEKDAY: "1", STUB_TUESDAY_ENABLED: "enabled" });
      expect(mon.runs.some((l) => l.includes("ai-digest-run-check-sent-previous") && / check-sent --previous$/.test(l))).toBe(true);
      for (const wd of ["5", "6", "7"]) {
        const r = wrap(["check"], { ...base, STUB_WEEKDAY: wd, STUB_TUESDAY_ENABLED: "enabled" });
        expect(r.runs.some((l) => / check-sent$/.test(l)), wd).toBe(true);
        expect(r.runs.some((l) => l.includes("--previous") || l.includes("--tuesday")), wd).toBe(false);
      }
    });

    it("an unsent Tuesday edition alarms check-sent-tuesday-exit1 (a check-sent exit 1)", () => {
      freshDaily();
      const r = wrap(["check"], { ...base, STUB_WEEKDAY: "3", STUB_TUESDAY_ENABLED: "enabled", STUB_EXIT_check_sent: "1" });
      expect(r.code).toBe(1);
      expect(reasonsOf(r)).toEqual(["check-sent-tuesday-exit1"]);
    });

    it("an enabled but inactive Tuesday timer alarms tuesday-timer; a disabled one is never asked about", () => {
      freshDaily();
      const bad = wrap(["check"], { ...base, STUB_WEEKDAY: "6", STUB_TUESDAY_ENABLED: "enabled", STUB_TUESDAY_ACTIVE: "inactive" });
      expect(bad.out).toContain("run: mode=check timer=ai-digest-tuesday.timer enabled=enabled active=inactive");
      expect(reasonsOf(bad)).toEqual(["tuesday-timer"]);
      const off = wrap(["check"], { ...base, STUB_WEEKDAY: "6", STUB_TUESDAY_ACTIVE: "inactive" });
      expect(off.out).not.toContain("ai-digest-tuesday.timer");
      expect(off.code).toBe(0);
    });

    it("an empty is-enabled answer for the Tuesday timer is quiet: no systemctl-unknown, no line (the timer was never part of the check)", () => {
      freshDaily();
      const r = wrap(["check"], { ...base, STUB_WEEKDAY: "3", STUB_TUESDAY_ENABLED: "" });
      expect(r.code).toBe(0);
      expect(r.out).not.toContain("systemctl-unknown");
      expect(r.out).toContain("run: mode=check previous=sent\n");
    });
  });

  describe("daily guardian", () => {
    const alertLine = (r: ReturnType<typeof wrap>) => r.out.split("\n").find((l) => l.startsWith("run: mode=daily alert=")) ?? "";
    it("watches the Tuesday timer only while it is enabled: an inactive one is the advisory guardian-timer", () => {
      const off = wrap(["daily"], { ...base, STUB_TUESDAY_ACTIVE: "inactive" });
      expect(off.out).not.toContain("ai-digest-tuesday.timer");
      expect(alertLine(off)).toBe("run: mode=daily alert=no");
      const ok = wrap(["daily"], { ...base, STUB_TUESDAY_ENABLED: "enabled" });
      expect(ok.out).toContain("run: mode=daily timer=ai-digest-tuesday.timer enabled=enabled active=active\n");
      expect(alertLine(ok)).toBe("run: mode=daily alert=no");
      const bad = wrap(["daily"], { ...base, STUB_TUESDAY_ENABLED: "enabled", STUB_TUESDAY_ACTIVE: "inactive" });
      expect(alertLine(bad)).toBe("run: mode=daily alert=yes reasons=guardian-timer");
      expect(existsSync(join(appDir, "last-daily-ok"))).toBe(true);
    });
  });

  describe("manual", () => {
    it("a Tuesday timer within the window refuses a manual run, and a running Tuesday service does too", () => {
      const mk = (extra: Record<string, string>) => {
        const dirs = join(appDir, "manual");
        mkdirSync(join(dirs, "requests"), { recursive: true });
        mkdirSync(join(dirs, "state"), { recursive: true });
        chmodSync(dirs, 0o755);
        const id = `${NOW}-${"a".repeat(32)}`;
        writeFileSync(join(dirs, "requests", `fetch.${id}`), "");
        const r = wrap(["manual"], { STUB_EPOCH: String(NOW), ...extra });
        return { r, state: readFileSync(join(dirs, "state", `${id}.state`), "utf8") };
      };
      const soon = mk({ STUB_NEXT_tuesday: `@${NOW + 19 * 60}` });
      expect(soon.state).toContain("reason=schedule-soon");
      expect(soon.r.log).toContain("ai-digest-tuesday.timer");
      rmSync(join(appDir, "manual"), { recursive: true, force: true });
      const run = mk({ STUB_TUESDAY_SHOW_ACTIVE: "active" });
      expect(run.r.log).toContain("ActiveState ai-digest-tuesday.service");
      expect(run.state).toContain("reason=scheduled-run-active");
    });
  });
});

describe("ai-digest-run: Friday outcome reasons (audit-m3-fixes p6, OB-376 OB-377)", () => {
  const NOW = 1700000000;
  const reasonsOf = (r: ReturnType<typeof wrap>) => /alert=yes reasons=(\S+)/.exec(r.out.split("\n").find((l) => l.startsWith("run: mode=friday alert=")) ?? "")?.[1] ?? "";
  const run = (send: string, exit = "1") => wrap(["friday"], { STUB_EPOCH: String(NOW), STUB_EXIT_send: exit, STUB_OUT_send: `send: recipients=env count=1\n${send}\n` });
  const cases = Object.entries(FRIDAY_OUTCOME_LINES).flatMap(([reason, l]) => [
    [reason, "current", l.current] as const,
    ...(l.previous ? [[reason, "previous", l.previous] as const] : []),
  ]);

  it.each(cases)("%s on the %s image's line is recorded and printed", (reason, _image, line) => {
    const r = run(line);
    expect(reasonsOf(r)).toBe(reason);
    expect(r.out).toContain(`run: mode=friday alert=yes reasons=${reason}`);
  });

  it("a build exit 2 skips send and records build-failed", () => {
    const r = wrap(["friday"], { STUB_EPOCH: String(NOW), STUB_EXIT_build_digest: "2" });
    expect(r.out).toContain("run: mode=friday step=send skipped (build-digest exit 2)");
    expect(reasonsOf(r)).toBe("build-failed");
  });

  it("a build exit 1 (skipped items only) is not build-failed", () => {
    const r = wrap(["friday"], { STUB_EPOCH: String(NOW), STUB_EXIT_build_digest: "1" });
    expect(reasonsOf(r)).not.toContain("build-failed");
  });

  it("an orphaned week on the build line records edition-orphaned too", () => {
    const line = "build-digest: week=2026-W47 edition=2026-W47-5 already sent; nothing added by=week orphaned=1";
    const r = wrap(["friday"], { STUB_EPOCH: String(NOW), STUB_EXIT_build_digest: "1", STUB_OUT_build_digest: `${line}\n` });
    expect(reasonsOf(r)).toBe("edition-orphaned");
  });

  it("an orphaned week named by both the build and the send line is one edition-orphaned reason (impl review F1)", () => {
    const r = wrap(["friday"], {
      STUB_EPOCH: String(NOW),
      STUB_EXIT_build_digest: "1",
      STUB_OUT_build_digest: "build-digest: week=2026-W47 already sent; nothing added by=week orphaned=1\n",
      STUB_EXIT_send: "1",
      STUB_OUT_send: "send: recipients=env count=1\nsend: week=2026-W47 already sent at 2026-11-20T07:00:05Z; nothing sent by=week orphaned=1\n",
    });
    expect(reasonsOf(r)).toBe("edition-orphaned");
  });

  it("a clean sent week and an already-sent line record nothing", () => {
    const r = wrap(["friday"], { STUB_EPOCH: String(NOW), STUB_OUT_send: "send: week=2026-W47 already sent at 2026-11-20T07:00:05Z; nothing sent\n" });
    expect(reasonsOf(r)).toBe("");
  });

  it("the script spells the outcome EREs verbatim", () => {
    const sh = readFileSync(WRAPPER, "utf8");
    for (const ere of Object.values(FRIDAY_OUTCOME_EREs)) expect(sh).toContain(ere);
  });

  it("every literal check_fail word of friday_alerts and mode_friday has a FRIDAY_SENTENCE entry, and no other entry exists", () => {
    const sh = readFileSync(WRAPPER, "utf8");
    const body = (name: string) => new RegExp(`^${name}\\(\\) \\{\\n[\\s\\S]*?\\n\\}\\n`, "m").exec(sh)![0];
    const words = new Set([...(body("friday_alerts") + body("mode_friday")).matchAll(/check_fail ([a-z-]+)/g)].map((m) => m[1]!));
    // stamp-failed reaches the record through write_stamp -> stamp_failed, shared with the check: the generic intro
    // stands and the journal line `stamp=failed name=` says which file, so it has no sentence of its own.
    const EXCLUDED = ["stamp-failed"];
    for (const w of EXCLUDED) words.delete(w);
    expect([...words].sort()).toEqual(Object.keys(FRIDAY_SENTENCE).sort());
  });

  it("every CHECK_SENTENCE key is a literal check_fail word of mode_check, check_alerts or a helper they call", () => {
    const sh = readFileSync(WRAPPER, "utf8");
    const body = (name: string) => new RegExp(`^${name}\\(\\) \\{\\n[\\s\\S]*?\\n\\}\\n`, "m").exec(sh)![0];
    const words = new Set([...(body("mode_check") + body("check_alerts") + body("check_previous")).matchAll(/check_fail "?([a-z-]+)/g)].map((m) => m[1]!));
    for (const k of Object.keys(CHECK_SENTENCE)) expect(words.has(k), k).toBe(true);
  });
});

describe("ai-digest-run check: served URL (OB-416)", () => {
  const NOW = 1700000000;
  const CUR = `${IMAGE}:${SHA}`;
  const READY_YES = "ready=yes\\nconfig=ok\\ndb=ok version=1/1\\nsmtp=ok\\n";
  const on = { STUB_EPOCH: String(NOW), STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_IMAGE: CUR, STUB_READY_BODY: READY_YES };
  const site = () => join(dir, "caddy", "site.caddy");
  const dropin = () => join(dir, "caddy", "dropin.conf");
  const reasons = (r: ReturnType<typeof wrap>) => {
    const m = /--reasons (\S+)/.exec(r.record ?? "");
    return m ? m[1].split(",") : [];
  };
  const urlExecs = (r: ReturnType<typeof wrap>) => (r.log.match(/^DOCKER exec .*PORTAL_PUBLIC_URL/gm) ?? []).length;
  const urlLine = (r: ReturnType<typeof wrap>) => /^run: mode=check portal_url=.*$/m.exec(r.out)?.[0];
  const writeSite = (head: string) => {
    mkdirSync(join(dir, "caddy"), { recursive: true });
    writeFileSync(site(), `# comment\n\n${head}\n  reverse_proxy 127.0.0.1:3100\n}\n`);
  };
  beforeEach(() => {
    rmSync(join(dir, "caddy"), { recursive: true, force: true });
    const f = join(appDir, "last-daily-ok");
    writeFileSync(f, `${NOW - 3600}\n`);
    chmodSync(f, 0o600);
  });

  it("the same host (Variant A): ok, one bounded exec, no reason", () => {
    writeSite("portal.example {");
    const r = wrap(["check"], on);
    expect(urlLine(r)).toBe("run: mode=check portal_url=ok");
    expect(r.log).toContain("TIMEOUT 15 docker exec ai-digest-portal node -e");
    expect(urlExecs(r)).toBe(1);
    expect(reasons(r)).toEqual([]);
    expect(r.code).toBe(0);
  });
  it("another host: mismatch, reason portal-url, exit 1", () => {
    writeSite("other.example {");
    const r = wrap(["check"], on);
    expect(urlLine(r)).toBe("run: mode=check portal_url=mismatch");
    expect(reasons(r)).toEqual(["portal-url"]);
    expect(r.code).toBe(1);
  });
  it("Variant B: the placeholder and the drop-in value", () => {
    writeSite("{$AI_DIGEST_PORTAL_DOMAIN} {");
    writeFileSync(dropin(), "[Service]\nEnvironment=AI_DIGEST_PORTAL_DOMAIN=Portal.Example\n");
    expect(urlLine(wrap(["check"], on))).toBe("run: mode=check portal_url=ok");
    writeFileSync(dropin(), '[Service]\nEnvironment="AI_DIGEST_PORTAL_DOMAIN=other.example"\n');
    const r = wrap(["check"], on);
    expect(urlLine(r)).toBe("run: mode=check portal_url=mismatch");
    expect(reasons(r)).toEqual(["portal-url"]);
  });
  it("Variant B with a missing drop-in: unknown cause=dropin, no reason", () => {
    writeSite("{$AI_DIGEST_PORTAL_DOMAIN} {");
    const r = wrap(["check"], on);
    expect(urlLine(r)).toBe("run: mode=check portal_url=unknown cause=dropin");
    expect(reasons(r)).toEqual([]);
    expect(r.code).toBe(0);
  });
  it("a missing site file: unknown cause=site_file, no reason", () => {
    const r = wrap(["check"], on);
    expect(urlLine(r)).toBe("run: mode=check portal_url=unknown cause=site_file");
    expect(reasons(r)).toEqual([]);
    expect(r.code).toBe(0);
  });
  it.each([
    ["failing exec", { STUB_URL_EXIT: "124", STUB_URL_OUT: "" }],
    ["empty output", { STUB_URL_OUT: "" }],
    ["malformed output", { STUB_URL_OUT: "portal.example; rm -rf /" }],
  ])("%s: unknown cause=exec, no reason", (_n, env) => {
    writeSite("portal.example {");
    const r = wrap(["check"], { ...on, ...env });
    expect(urlLine(r)).toBe("run: mode=check portal_url=unknown cause=exec");
    expect(reasons(r)).toEqual([]);
    expect(r.code).toBe(0);
  });
  it("an enabled but inactive portal: unknown cause=exec, no exec", () => {
    writeSite("portal.example {");
    const r = wrap(["check"], { ...on, STUB_PORTAL_ACTIVE: "inactive" });
    expect(urlLine(r)).toBe("run: mode=check portal_url=unknown cause=exec");
    expect(urlExecs(r)).toBe(0);
    expect(reasons(r)).not.toContain("portal-url");
  });
  it.each([
    ["a list with a www address", "other.example, Portal.Example {", "ok"],
    ["an https address", "https://portal.example {", "ok"],
    ["an https address with :443", "https://portal.example:443 {", "ok"],
    ["a list that names none", "a.example, b.example {", "mismatch"],
  ])("%s: %s", (_n, head, word) => {
    writeSite(head);
    const r = wrap(["check"], on);
    expect(urlLine(r)).toBe(`run: mode=check portal_url=${word}`);
    expect(reasons(r)).toEqual(word === "ok" ? [] : ["portal-url"]);
  });
  it("upper-case and :443 on the portal side compare equal", () => {
    writeSite("portal.example {");
    expect(urlLine(wrap(["check"], { ...on, STUB_URL_OUT: "PORTAL.Example:443" }))).toBe("run: mode=check portal_url=ok");
  });
  it.each([
    ["a wildcard", "*.example {"],
    ["a path", "portal.example/app {"],
    ["http", "http://portal.example {"],
    ["another placeholder", "{$OTHER} {"],
    ["no opening brace", "portal.example"],
    ["a good and a bad address", "other.example, *.example {"],
  ])("%s: unknown cause=parse, no reason", (_n, head) => {
    writeSite(head);
    const r = wrap(["check"], on);
    expect(urlLine(r)).toBe("run: mode=check portal_url=unknown cause=parse");
    expect(reasons(r)).toEqual([]);
    expect(r.code).toBe(0);
  });
  it("portal not enabled: not-enabled and no exec", () => {
    writeSite("other.example {");
    const r = wrap(["check"], { ...on, STUB_PORTAL_ENABLED: "disabled" });
    expect(urlLine(r)).toBe("run: mode=check portal_url=not-enabled");
    expect(urlExecs(r)).toBe(0);
  });
  it("no host string appears in any run: line", () => {
    writeSite("other.example {");
    const r = wrap(["check"], on);
    const runLines = r.out.split("\n").filter((l) => l.startsWith("run: "));
    expect(runLines.length).toBeGreaterThan(0);
    for (const l of runLines) expect(l).not.toMatch(/portal\.example|other\.example/i);
  });
});
