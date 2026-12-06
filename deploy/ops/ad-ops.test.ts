// Forced command `ad-ops` and root script `ad-ops-root`, spawned through /bin/bash (Bash 3.2 on macOS) with stubs.
// No network, Docker or sudo: a stub `sudo`/`logger` records argv, root-script tests run in dry-run mode.
import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MANUAL_PATH_FIXTURES, NOT_PICKED_UP_SECONDS } from "../manual-fixtures";
import { NO_CHAT, NO_DEMO, NO_M3, NO_STORES, READINESS_FIXTURES } from "../readiness-fixtures";

const execFileAsync = promisify(execFile);
const SHIM = resolve("deploy/ops/ad-ops");
const ROOT = resolve("deploy/ops/ad-ops-root");
const SHA = "0123456789abcdef0123456789abcdef01234567";

let dir: string;
let appDir: string;
let stubBin: string;
let log: string;

// While true, a journalctl stub's output gets the `-o short-iso` prefix `<ISO> <host> <ident>[<pid>]: ` per line (the
// `ad-backup` tag without `[pid]` and with the `+01:00` offset spelling, the others `+0100`), as the real journal prints it.
let isoJournal = false;
function stub(name: string, body: string) {
  if (name === "journalctl" && isoJournal) {
    body = [
      "__body() {",
      body,
      "}",
      'if [ "$2" = ad-backup ]; then stamp="2026-11-13T05:00:00+01:00"; pid=""; else stamp="2026-11-13T05:00:00+0100"; pid="[42]"; fi',
      '__body "$@" | while IFS= read -r l; do printf \'%s host-name %s%s: %s\\n\' "$stamp" "$2" "$pid" "$l"; done',
    ].join("\n");
  }
  writeFileSync(join(stubBin, name), `#!/bin/bash\n${body}\n`);
  chmodSync(join(stubBin, name), 0o755);
}

function installSystemctl() {
  stub(
  "systemctl",
  [
    'echo "SYSTEMCTL $*" >>"$STUB_LOG"',
    'case "$1" in',
    '  is-enabled) case "$2" in ai-digest-manual.path) echo "${STUB_MP_ENABLED-}"; exit 0 ;; ai-digest-backup.timer) echo "${STUB_BACKUP_ENABLED-}"; exit 0 ;; ai-digest-daily.timer | ai-digest-check.timer | ai-digest-friday.timer | ai-digest-tuesday.timer) n="STUB_TIMER_${2#ai-digest-}"; n="${n%.timer}"; echo "${!n-}"; exit 0 ;; esac; if [[ "${STUB_PORTAL_ENABLED:-not-found}" == not-found ]]; then echo "Failed to get unit file state for ai-digest-portal.service: No such file or directory" >&2; exit 1; fi; echo "$STUB_PORTAL_ENABLED"; exit 0 ;;',
    '  is-active) echo "${STUB_PORTAL_ACTIVE:-inactive}"; exit 3 ;;',
    '  show) case "$*" in *ActiveState*) echo "${STUB_MP_ACTIVE-}" ;; *Result*) echo "${STUB_MP_RESULT-}" ;; esac; exit 0 ;;',
    "esac",
    "exit 0",
  ].join("\n"),
);
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "ad-ops-test-"));
  appDir = join(dir, "app");
  stubBin = join(dir, "bin");
  log = join(dir, "stub.log");
  mkdirSync(appDir);
  mkdirSync(stubBin);
  stub("sudo", 'echo "SUDO $*" >>"$STUB_LOG"\nexit "${STUB_EXIT:-0}"');
  stub("logger", 'echo "LOGGER $*" >>"$STUB_LOG"');
  // docker stub: `run` copies the file after --env-file to $STUB_ENVFILE_COPY (its mode to .mode), prints
  // STUB_DOCKER_RUN_STDOUT and exits STUB_DOCKER_RUN_EXIT (default 0); every other subcommand prints
  // STUB_DOCKER_STDERR on stderr and exits STUB_DOCKER_EXIT (default 0).
  stub(
    "docker",
    [
      'echo "DOCKER $*" >>"$STUB_LOG"',
      'if [[ "$1" == run ]]; then',
      '  prev=""',
      '  for a in "$@"; do',
      '    if [[ "$prev" == --env-file && -n "${STUB_ENVFILE_COPY:-}" ]]; then',
      '      cp "$a" "$STUB_ENVFILE_COPY"; ls -l "$a" | cut -c1-10 >"$STUB_ENVFILE_COPY.mode"',
      "    fi",
      '    prev="$a"',
      "  done",
      '  if [[ -n "${STUB_DOCKER_RUN_STDOUT:-}" ]]; then printf \'%s\\n\' "$STUB_DOCKER_RUN_STDOUT"; fi',
      '  exit "${STUB_DOCKER_RUN_EXIT:-0}"',
      "fi",
      'if [[ "$1" == exec ]]; then',
      '  if [[ "$*" == *cache-control* ]]; then',
      '    if [[ -n "${STUB_LANDING_OUT-}" ]]; then printf \'%s\\n\' "$STUB_LANDING_OUT"; fi',
      '    exit "${STUB_LANDING_EXIT:-0}"',
      "  fi",
      '  if [[ -n "${STUB_READY_BODY:-}" ]]; then printf \'%s\\n\' "$STUB_READY_BODY"; fi',
      '  exit "${STUB_EXEC_EXIT:-0}"',
      "fi",
      'if [[ "$1" == inspect ]]; then',
      '  case "$*" in',
      '    *Config.Image*) printf "%s" "${STUB_PORTAL_IMAGE-}" ;;',
      '    *Health*) printf "%s" "${STUB_PORTAL_HEALTH-}" ;;',
      "  esac",
      '  exit "${STUB_INSPECT_EXIT:-0}"',
      "fi",
      'if [[ -n "${STUB_DOCKER_STDERR:-}" ]]; then printf \'%s\\n\' "$STUB_DOCKER_STDERR" >&2; fi',
      'exit "${STUB_DOCKER_EXIT:-0}"',
    ].join("\n"),
  );
  // systemctl stub for the portal lines of status: STUB_PORTAL_ENABLED (is-enabled) and STUB_PORTAL_ACTIVE (is-active).
  installSystemctl();
  stub("flock", 'echo "FLOCK $*" >>"$STUB_LOG"\nexit "${STUB_FLOCK_EXIT:-0}"');
  // timeout stub: logs, exits STUB_TIMEOUT_EXIT when set, otherwise drops its two options and execs the rest.
  stub(
    "timeout",
    'echo "TIMEOUT $*" >>"$STUB_LOG"\nif [[ -n "${STUB_TIMEOUT_EXIT:-}" ]]; then exit "$STUB_TIMEOUT_EXIT"; fi\nif [[ "$1" == --kill-after=* ]]; then shift 2; else shift 1; fi\nexec "$@"',
  );
});
beforeEach(() => {
  writeFileSync(log, "");
  for (const name of readdirSync(appDir)) {
    if (name === "deploy.env") continue;
    rmSync(join(appDir, name), { recursive: true, force: true });
  }
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function shim(command: string, env: Record<string, string> = {}) {
  const r = spawnSync("/bin/bash", [SHIM], {
    encoding: "utf8",
    env: { PATH: `${stubBin}:${process.env.PATH}`, SSH_ORIGINAL_COMMAND: command, STUB_LOG: log, ...env } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr, log: readFileSync(log, "utf8") };
}

function root(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync("/bin/bash", [ROOT, ...args], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      AD_OPS_DRY_RUN: "1",
      AD_OPS_APP_DIR: appDir,
      AD_OPS_TEST_PATH: stubBin,
      STUB_LOG: log,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

// The landing JS of `portal_state`, read from the script (`local landing_js='…'`).
function landingJs(): string {
  const m = /local landing_js='([^\n]*)'\n/.exec(readFileSync(ROOT, "utf8"));
  if (!m) throw new Error("landing_js not found in ad-ops-root");
  return m[1]!;
}

const IMG = "ghcr.io/vince307/ai-digest";
const M3_NAMES = ["plan", "guests", "newsletter", "editions"] as const;
// The status prints the M-3 four, then `portal_demo_db=` (OB-436), then `portal_landing=`; the M-3 helpers stay four keys.
const M3_UNKNOWN_KEYS = [...M3_NAMES.map((n) => `portal_${n}_db=unknown`), "portal_demo_db=unknown"];
const M3_UNKNOWN = M3_UNKNOWN_KEYS.map((k) => `${k}\n`).join("");
const UNKNOWN_CHAT = ["portal_chat=unknown", "portal_chat_reason=unknown", "portal_chat_bin=unknown", "portal_chat_db=unknown", "portal_share_db=unknown"];
const UNKNOWN_STORES = ["portal_settings_db=unknown", "portal_usage_db=unknown"];
const PORTAL_NONE = `portal=not-found\nportal_active=inactive\nportal_tag=none\nportal_health=none\nportal_ready=unknown\nportal_problems=unknown\nportal_chat=unknown\nportal_chat_reason=unknown\nportal_chat_bin=unknown\nportal_chat_db=unknown\nportal_share_db=unknown\nportal_settings_db=unknown\nportal_usage_db=unknown\n${M3_UNKNOWN}portal_landing=unknown\n`;

const EXTRA_NONE =
  "manual_path=unknown\nmanual_path_active=unknown\nmanual_path_result=unknown\nmanual_path_orphan=no\nbackup_timer=unknown\nbackup_people=disabled\nbackup_ok_age=missing\npull_ok_age=missing\n" +
  "daily_ok_age=missing\nsettings_store_since_age=missing\nrecord_failed_age=missing\nportal_errors_unknown_since_age=missing\n" +
  "daily_timer=unknown\ncheck_timer=unknown\nfriday_timer=unknown\ntuesday_timer=unknown\n";

describe("ad-ops shim", () => {
  it.each(["help", "status", "runs"])("hands %s to sudo -n on the root script", (cmd) => {
    const r = shim(cmd);
    expect(r.code).toBe(0);
    expect(r.log).toContain(`SUDO -n /usr/local/sbin/ad-ops-root ${cmd}`);
  });

  it("passes the sudo exit code through", () => {
    expect(shim("status", { STUB_EXIT: "7" }).code).toBe(7);
  });

  it.each([
    ["semicolon", "status;id"],
    ["command substitution", "status $(id)"],
    ["backtick", "status `id`"],
    ["pipe", "status | cat"],
    ["redirect", "status > /tmp/x"],
    ["glob", "status *"],
    ["tilde", "status ~"],
    ["quote", "status 'x'"],
    ["tab", "status\tx"],
    ["newline", "status\nid"],
    ["empty command", ""],
    ["seven words", "a b c d e f g"],
  ])("rejects %s with exit 2, no sudo, and logs it", (_n, cmd) => {
    const r = shim(cmd);
    expect(r.code).toBe(2);
    expect(r.log).not.toContain("SUDO");
    expect(r.log).toContain("LOGGER -t ad-ops");
    expect(r.err).toContain("ad-ops: ");
  });
});

describe("ad-ops-root", () => {
  const writeEnv = (content: string) => writeFileSync(join(appDir, "deploy.env"), content);

  it("help prints the command list, extra args exit 2", () => {
    const r = root(["help"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("status");
    expect(r.out).toContain("probe-transcripts");
    expect(r.out).toContain("exit codes: 0 ");
    expect(r.out).toContain("3 the probe did not run");
    expect(r.out).not.toContain("available from F-01");
    expect(root(["help", "x"]).code).toBe(2);
  });

  it("status with a valid tag reports image_present yes, and no when docker fails", () => {
    writeEnv(`APP_TAG=${SHA}\n`);
    const yes = root(["status"]);
    expect(yes.code).toBe(0);
    expect(yes.out).toBe(`app_tag=${SHA}\nimage=ghcr.io/vince307/ai-digest\nimage_present=yes\nproxy_file=none\n${PORTAL_NONE}${EXTRA_NONE}`);
    const no = root(["status"], { STUB_DOCKER_EXIT: "1", STUB_DOCKER_STDERR: "Error response from daemon: No such image: x" });
    expect(no.out).toContain("image_present=no");
    // A daemon error is not "absent": the state is unknown.
    const unknown = root(["status"], { STUB_DOCKER_EXIT: "1", STUB_DOCKER_STDERR: "Cannot connect to the Docker daemon" });
    expect(unknown.out).toContain("image_present=unknown\n");
  });

  describe("status portal lines", () => {
    const portalLines = (out: string) => out.split("\n").filter((l) => l.startsWith("portal") && !l.startsWith("portal_errors_unknown_since_age="));

    it("enabled, active, on the right tag and healthy", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["status"], {
        STUB_PORTAL_ENABLED: "enabled",
        STUB_PORTAL_ACTIVE: "active",
        STUB_PORTAL_IMAGE: `${IMG}:${SHA}`,
        STUB_PORTAL_HEALTH: "healthy",
      });
      expect(r.code).toBe(0);
      expect(r.out).toBe(
        `app_tag=${SHA}\nimage=${IMG}\nimage_present=yes\nproxy_file=none\n` +
          `portal=enabled\nportal_active=active\nportal_tag=${SHA}\nportal_health=healthy\nportal_ready=unknown\nportal_problems=unknown\nportal_chat=unknown\nportal_chat_reason=unknown\nportal_chat_bin=unknown\nportal_chat_db=unknown\nportal_share_db=unknown\nportal_settings_db=unknown\nportal_usage_db=unknown\n${M3_UNKNOWN}portal_landing=unknown\n${EXTRA_NONE}`,
      );
    });

    it("installed but disabled, no container", () => {
      const r = root(["status"], { STUB_PORTAL_ENABLED: "disabled", STUB_PORTAL_ACTIVE: "inactive", STUB_INSPECT_EXIT: "1" });
      expect(portalLines(r.out)).toEqual(["portal=disabled", "portal_active=inactive", "portal_tag=none", "portal_health=none", "portal_ready=unknown", "portal_problems=unknown", ...UNKNOWN_CHAT, ...UNKNOWN_STORES, ...M3_UNKNOWN_KEYS, "portal_landing=unknown"]);
    });

    it("unit not installed: not-found, and a missing container is none", () => {
      const r = root(["status"], { STUB_INSPECT_EXIT: "1" });
      expect(r.code).toBe(0);
      expect(portalLines(r.out)).toEqual(["portal=not-found", "portal_active=inactive", "portal_tag=none", "portal_health=none", "portal_ready=unknown", "portal_problems=unknown", ...UNKNOWN_CHAT, ...UNKNOWN_STORES, ...M3_UNKNOWN_KEYS, "portal_landing=unknown"]);
    });

    it("a container on a different tag reports that tag", () => {
      const other = "b".repeat(40);
      const r = root(["status"], {
        STUB_PORTAL_ENABLED: "enabled",
        STUB_PORTAL_ACTIVE: "active",
        STUB_PORTAL_IMAGE: `${IMG}:${other}`,
        STUB_PORTAL_HEALTH: "unhealthy",
      });
      expect(portalLines(r.out)).toContain(`portal_tag=${other}`);
      expect(portalLines(r.out)).toContain("portal_health=unhealthy");
    });

    it("never prints raw inspect or systemctl output: unknown values collapse to fixed words", () => {
      const r = root(["status"], {
        STUB_PORTAL_ENABLED: "masked; id",
        STUB_PORTAL_ACTIVE: "weird $(id)",
        STUB_PORTAL_IMAGE: "evil.example/x:tag;rm",
        STUB_PORTAL_HEALTH: "secret-garbage",
      });
      expect(portalLines(r.out)).toEqual(["portal=other", "portal_active=other", "portal_tag=invalid", "portal_health=none", "portal_ready=unknown", "portal_problems=unknown", ...UNKNOWN_CHAT, ...UNKNOWN_STORES, ...M3_UNKNOWN_KEYS, "portal_landing=unknown"]);
      expect(r.out).not.toMatch(/evil|garbage|masked|weird/);
    });

    describe("readiness", () => {
      const live = { STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_ACTIVE: "active", STUB_PORTAL_IMAGE: `${IMG}:${SHA}`, STUB_PORTAL_HEALTH: "healthy" };
      const ready = (body: string, extra: Record<string, string> = {}) =>
        portalLines(root(["status"], { ...live, STUB_READY_BODY: body, ...extra }).out).filter((l) => /^portal_(ready|problems)=/.test(l));
      const chatKeys = (body: string) =>
        portalLines(root(["status"], { ...live, STUB_READY_BODY: body }).out).filter((l) => /^portal_(chat|share_db)/.test(l));

      it("ready=yes reads portal_ready=yes and portal_problems=none", () => {
        expect(ready("ready=yes\nconfig=ok\ndb=ok")).toEqual(["portal_ready=yes", "portal_problems=none"]);
      });

      it("ready=no lists config names and db codes", () => {
        expect(ready("ready=no\nconfig=invalid problems=PORTAL_LOGIN_EMAIL,SMTP_PASS\ndb=MIGRATION_GAP detail")).toEqual([
          "portal_ready=no",
          "portal_problems=PORTAL_LOGIN_EMAIL,SMTP_PASS,db=MIGRATION_GAP",
        ]);
      });

      it("a failing exec, an empty or a ready-less body is unknown", () => {
        expect(ready("", { STUB_EXEC_EXIT: "1" })).toEqual(["portal_ready=unknown", "portal_problems=unknown"]);
        expect(ready("<html>502</html>")).toEqual(["portal_ready=unknown", "portal_problems=unknown"]);
      });

      it("drops every value that is not a config name or a db code (planted secret never reaches status)", () => {
        const r = root(["status"], {
          ...live,
          STUB_READY_BODY: "ready=no\nconfig=invalid problems=lowercase-secret-value,PORTAL_LOGIN_EMAIL\ndb=secret value here",
        });
        expect(r.out).toContain("portal_problems=PORTAL_LOGIN_EMAIL,db=secret\n");
        expect(r.out).not.toMatch(/lowercase-secret|value here/);
      });

      it.each(READINESS_FIXTURES.map((f) => [f.name, f] as const))("shared fixture: %s", (_n, f) => {
        expect(ready(f.lines.join("\n"))).toEqual([`portal_ready=${f.ready}`, `portal_problems=${f.problems}`]);
      });

      it.each(READINESS_FIXTURES.map((f) => [f.name, f] as const))("shared fixture chat keys: %s", (_n, f) => {
        const c = f.chat ?? NO_CHAT;
        expect(chatKeys(f.lines.join("\n"))).toEqual([
          `portal_chat=${c.mode}`,
          `portal_chat_reason=${c.reason}`,
          `portal_chat_bin=${c.bin}`,
          `portal_chat_db=${c.chatDb}`,
          `portal_share_db=${c.shareDb}`,
        ]);
      });

      const storeKeys = (body: string) =>
        portalLines(root(["status"], { ...live, STUB_READY_BODY: body }).out).filter((l) => /^portal_(settings|usage)_db=/.test(l));

      it.each(READINESS_FIXTURES.map((f) => [f.name, f] as const))("shared fixture store keys: %s", (_n, f) => {
        const w = f.stores ?? NO_STORES;
        expect(storeKeys(f.lines.join("\n"))).toEqual([`portal_settings_db=${w.settingsDb}`, `portal_usage_db=${w.usageDb}`]);
      });

      it("the store keys follow portal_share_db and precede portal_landing; unknown readiness forces both to unknown", () => {
        const lines = portalLines(root(["status"], { ...live, STUB_READY_BODY: "ready=yes\nusage_db=write_fault\nsettings_db=ok" }).out);
        const i = lines.findIndex((l) => l.startsWith("portal_share_db="));
        expect(lines.slice(i + 1, i + 3)).toEqual(["portal_settings_db=ok", "portal_usage_db=write_fault"]);
        expect(storeKeys("usage_db=write_fault\nsettings_db=ok\nhello")).toEqual(UNKNOWN_STORES);
      });

      const m3Keys = (body: string) =>
        portalLines(root(["status"], { ...live, STUB_READY_BODY: body }).out).filter((l) => /^portal_(plan|guests|newsletter|editions)_db=/.test(l));

      it.each(READINESS_FIXTURES.map((f) => [f.name, f] as const))("shared fixture M-3 store keys: %s", (_n, f) => {
        const w = f.m3 ?? NO_M3;
        expect(m3Keys(f.lines.join("\n"))).toEqual([`portal_plan_db=${w.planDb}`, `portal_guests_db=${w.guestsDb}`, `portal_newsletter_db=${w.newsletterDb}`, `portal_editions_db=${w.editionsDb}`]);
      });

      const demoKey = (body: string) => portalLines(root(["status"], { ...live, STUB_READY_BODY: body }).out).filter((l) => l.startsWith("portal_demo_db="));

      it.each(READINESS_FIXTURES.map((f) => [f.name, f] as const))("shared fixture demo store key: %s", (_n, f) => {
        expect(demoKey(f.lines.join("\n"))).toEqual([`portal_demo_db=${f.demo ?? NO_DEMO}`]);
      });

      it("portal_demo_db follows portal_editions_db and portal_landing follows it; a missing line or unknown readiness is unknown; planted text is other", () => {
        const lines = portalLines(root(["status"], { ...live, STUB_READY_BODY: "ready=yes\neditions_db=ok\ndemo_db=SQLITE_CORRUPT" }).out);
        const i = lines.indexOf("portal_editions_db=ok");
        expect(lines.slice(i, i + 3)).toEqual(["portal_editions_db=ok", "portal_demo_db=SQLITE_CORRUPT", expect.stringMatching(/^portal_landing=/)]);
        expect(demoKey("ready=yes\nusage_db=ok")).toEqual(["portal_demo_db=unknown"]);
        expect(demoKey("demo_db=ok\nhello")).toEqual(["portal_demo_db=unknown"]);
        expect(demoKey("ready=yes\ndemo_db=$(id) x")).toEqual(["portal_demo_db=other"]);
      });

      it("the four M-3 store keys follow portal_usage_db, each its own word, then portal_demo_db, and precede portal_landing", () => {
        const out = root(["status"], { ...live, STUB_READY_BODY: "ready=yes\nusage_db=write_fault\nplan_db=ok version=1/1\nguests_db=absent\nnewsletter_db=DB_TOO_NEW\neditions_db=SQLITE_CORRUPT" });
        const lines = portalLines(out.out);
        const i = lines.findIndex((l) => l.startsWith("portal_usage_db="));
        expect(lines.slice(i, i + 7)).toEqual([
          "portal_usage_db=write_fault",
          "portal_plan_db=ok",
          "portal_guests_db=absent",
          "portal_newsletter_db=DB_TOO_NEW",
          "portal_editions_db=SQLITE_CORRUPT",
          "portal_demo_db=unknown",
          expect.stringMatching(/^portal_landing=/),
        ]);
      });

      it("a previous-image body (no M-3 lines) and an unknown readiness give unknown; the usage word is not overwritten", () => {
        expect(m3Keys("ready=yes\nusage_db=ok")).toEqual(M3_NAMES.map((n) => `portal_${n}_db=unknown`));
        expect(m3Keys("plan_db=ok\nhello")).toEqual(M3_NAMES.map((n) => `portal_${n}_db=unknown`));
        const lines = portalLines(root(["status"], { ...live, STUB_READY_BODY: "ready=yes\nusage_db=ok\nplan_db=weird" }).out);
        expect(lines).toContain("portal_usage_db=ok");
        expect(lines).toContain("portal_plan_db=weird");
      });

      it("a planted M-3 value never reaches status", () => {
        const r = root(["status"], { ...live, STUB_READY_BODY: "ready=yes\nplan_db=ok;rm\nguests_db=$(id) x" });
        expect(r.out).not.toMatch(/\$\(id\)|;rm/);
        expect(m3Keys("ready=yes\nplan_db=ok;rm\nguests_db=$(id) x").slice(0, 2)).toEqual(["portal_plan_db=other", "portal_guests_db=other"]);
      });

      it("a planted store value never reaches status", () => {
        const r = root(["status"], { ...live, STUB_READY_BODY: "ready=yes\nsettings_db=ok;rm\nusage_db=$(id) x" });
        expect(r.out).not.toMatch(/\$\(id\)|;rm/);
      });

      it("a planted chat value never reaches status", () => {
        const r = root(["status"], { ...live, STUB_READY_BODY: "ready=yes\nchat_db=ok;rm\nchat=en$(id) reason=$(id) bin=found" });
        expect(r.out).not.toMatch(/\$\(id\)|;rm/);
      });

      it("ready=unknown forces all five chat keys to unknown even when chat lines were printed", () => {
        expect(chatKeys("chat_db=ok\nchat=enabled reason=none bin=found\nhello")).toEqual(UNKNOWN_CHAT);
      });

      it("no container: no docker exec, ready unknown; with one: a bounded exec with fixed argv", () => {
        root(["status"], { STUB_INSPECT_EXIT: "1" });
        expect(readFileSync(log, "utf8")).not.toContain("DOCKER exec");
        const r = root(["status"], { ...live, STUB_READY_BODY: "ready=yes" });
        expect(r.err).toMatch(/DRY: timeout 15 docker exec ai-digest-portal node -e /);
        expect(r.err).toContain("/api/health/ready");
        expect(r.err).not.toContain("smtp=1");
      });
    });

  describe("portal_landing (OB-215)", () => {
    const live = { STUB_PORTAL_ENABLED: "enabled", STUB_PORTAL_ACTIVE: "active", STUB_PORTAL_IMAGE: `${IMG}:${SHA}`, STUB_PORTAL_HEALTH: "healthy", STUB_READY_BODY: "ready=yes" };
    const landingOf = (extra: Record<string, string>, env = live) =>
      root(["status"], { ...env, ...extra }).out.split("\n").filter((l) => l.startsWith("portal_landing="));

    it.each(["ok", "predates", "shared_cache", "no_marker", "status_502", "status_307", "unknown"])("the word %s passes through", (w) => {
      expect(landingOf({ STUB_LANDING_OUT: w })).toEqual([`portal_landing=${w}`]);
    });
    it("a failing exec (timeout, no node) and an empty body are unknown", () => {
      expect(landingOf({ STUB_LANDING_EXIT: "1" })).toEqual(["portal_landing=unknown"]);
      expect(landingOf({ STUB_LANDING_EXIT: "124", STUB_LANDING_OUT: "ok" })).toEqual(["portal_landing=unknown"]);
      expect(landingOf({})).toEqual(["portal_landing=unknown"]);
    });
    it.each(["ok; rm -rf /", "<html>Zaloguj</html>", "status_5xx", "status_1234", "OK", "private, no-store"])(
      "a hostile or malformed stdout %j is unknown and never printed",
      (w) => {
        const r = root(["status"], { ...live, STUB_LANDING_OUT: w });
        expect(r.out).toContain("portal_landing=unknown\n");
        expect(r.out.split("\n").filter((l) => l.startsWith("portal") && !l.startsWith("portal_tag")).join("\n")).not.toMatch(/rm -rf|html|Zaloguj|no-store|5xx|1234/);
      },
    );
    it("no container: no landing exec and unknown", () => {
      expect(landingOf({ STUB_INSPECT_EXIT: "1", STUB_LANDING_OUT: "ok" }, {} as typeof live)).toEqual(["portal_landing=unknown"]);
      expect(readFileSync(log, "utf8")).not.toContain("cache-control");
    });
    it("readiness unknown (F10): no landing exec and unknown; ready=no still reads it", () => {
      expect(landingOf({ STUB_LANDING_OUT: "ok", STUB_READY_BODY: "" })).toEqual(["portal_landing=unknown"]);
      expect(readFileSync(log, "utf8")).not.toContain("cache-control");
      expect(landingOf({ STUB_LANDING_OUT: "ok", STUB_READY_BODY: "ready=no" })).toEqual(["portal_landing=ok"]);
    });
    it("the landing exec is bounded, fixed argv, loopback, no cookie", () => {
      const r = root(["status"], { ...live, STUB_LANDING_OUT: "ok" });
      expect(r.err).toMatch(/DRY: timeout 15 docker exec ai-digest-portal node -e .*cache-control/);
      expect(landingJs()).toContain("AbortSignal.timeout(10000)");
      expect(landingJs()).toContain('fetch("http://127.0.0.1:3000/"');
      expect(landingJs()).not.toMatch(/cookie|\$/i);
    });
    it("the line is printed after portal_usage_db and carries no page text or header value", () => {
      const lines = root(["status"], { ...live, STUB_LANDING_OUT: "shared_cache" }).out.split("\n");
      expect(lines.indexOf("portal_landing=shared_cache")).toBe(lines.indexOf(lines.find((l) => l.startsWith("portal_demo_db="))!) + 1);
    });

    // The word is computed inside the container: run the shipped JS against a local server (no Docker, no network).
    describe("the JS computes the word", () => {
      const NEEDLE = '<a class="login" href="/login"><span>Zaloguj</span>';
      let server: Server;
      let port: number;
      let reply: { status: number; cache?: string; body: string };
      beforeAll(async () => {
        server = createServer((_q, res) => {
          const h: Record<string, string> = {};
          if (reply.cache !== undefined) h["cache-control"] = reply.cache;
          res.writeHead(reply.status, h);
          res.end(reply.body);
        });
        await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
        port = (server.address() as AddressInfo).port;
      });
      afterAll(() => server.close());
      // Async spawn: the server shares this process, so a sync spawn would block its event loop.
      // The JS reads `.next/server/app/landing.html` relative to its cwd (the container's -w /app/portal): a real temp dir.
      let withLanding: string;
      let withoutLanding: string;
      let staleLanding: string;
      beforeAll(() => {
        const mk = (html: string | null) => {
          const d = mkdtempSync(join(tmpdir(), "landing-js-"));
          if (html !== null) {
            mkdirSync(join(d, ".next/server/app"), { recursive: true });
            writeFileSync(join(d, ".next/server/app/landing.html"), html);
          }
          return d;
        };
        withLanding = mk(`<html>${NEEDLE}</html>`);
        withoutLanding = mk(null);
        staleLanding = mk("<html>old header</html>");
      });
      afterAll(() => {
        for (const d of [withLanding, withoutLanding, staleLanding]) rmSync(d, { recursive: true, force: true });
      });
      const word = async (r: typeof reply, cwd?: string) => {
        reply = r;
        const js = landingJs().replace("127.0.0.1:3000", `127.0.0.1:${port}`);
        const { stdout } = await execFileAsync(process.execPath, ["-e", js], { encoding: "utf8", cwd: cwd ?? withLanding }).catch(() => ({ stdout: "" }));
        return stdout;
      };
      it.each([
        ["no landing.html", () => withoutLanding],
        ["a landing.html without the needle", () => staleLanding],
      ])("an image with %s: every failing word is predates, ok stays ok", async (_n, dir) => {
        expect(await word({ status: 200, cache: "public, max-age=60", body: "x" }, dir())).toBe("predates");
        expect(await word({ status: 200, cache: "private, no-store", body: "x" }, dir())).toBe("predates");
        expect(await word({ status: 307, cache: "private, no-store", body: "x" }, dir())).toBe("predates");
        expect(await word({ status: 200, cache: "private, no-store", body: `<html>${NEEDLE}</html>` }, dir())).toBe("ok");
      });
      it("an image whose landing.html carries the needle keeps the failing word", async () => {
        expect(await word({ status: 200, cache: "public, max-age=60", body: `<html>${NEEDLE}</html>` })).toBe("shared_cache");
        expect(await word({ status: 502, cache: "private, no-store", body: "x" })).toBe("status_502");
      });
      it.each([
        ["private, no-store", "ok"],
        ["private, no-cache, no-store, max-age=0, must-revalidate", "ok"],
        ["private, no-store, max-age=0", "ok"],
        ["public, max-age=60", "shared_cache"],
        ["private, no-store, s-maxage=60", "shared_cache"],
        ["private, no-store, max-age=60", "shared_cache"],
        ["private", "shared_cache"],
        [undefined, "shared_cache"],
      ])("200 with Cache-Control %j and the needle: %s", async (cache, expected) => {
        expect(await word({ status: 200, cache, body: `<html>${NEEDLE}</html>` })).toBe(expected);
      });
      it("200 with the right header but no needle: no_marker", async () => {
        expect(await word({ status: 200, cache: "private, no-store", body: "<span>Zaloguj</span>" })).toBe("no_marker");
      });
      it.each([[502], [307], [404]])("status %i: status_%i", async (status) => {
        expect(await word({ status, cache: "private, no-store", body: NEEDLE })).toBe(`status_${status}`);
      });
    });
  });

    it("reads only: fixed systemctl and docker inspect argv", () => {
      const r = root(["status"], { STUB_PORTAL_ENABLED: "enabled" });
      expect(r.err).toContain("DRY: systemctl is-enabled ai-digest-portal.service");
      expect(r.err).toContain("DRY: systemctl is-active ai-digest-portal.service");
      expect(r.err).not.toMatch(/systemctl (start|stop|restart|enable|disable)/);
    });
  });

  it("status reports proxy_file none, set and invalid without the value", () => {
    expect(root(["status"]).out).toContain("proxy_file=none\n");
    writeFileSync(join(appDir, "transcript-proxy"), "http://user:pass@100.64.0.1:8888\n", { mode: 0o600 });
    const set = root(["status"]);
    expect(set.out).toContain("proxy_file=set\n");
    expect(set.out + set.err).not.toMatch(/pass|100\.64/);
    chmodSync(join(appDir, "transcript-proxy"), 0o644);
    expect(root(["status"]).out).toContain("proxy_file=invalid\n");
  });

  it.each([
    ["no file", null, "none"],
    ["no key", "OTHER=1\n", "none"],
    ["bad tag", "APP_TAG=bad;tag\n", "invalid"],
    ["quoted valid tag", `APP_TAG="${SHA}"\n`, SHA],
    ["last line wins", `APP_TAG=${"a".repeat(40)}\nAPP_TAG=${SHA}\n`, SHA],
  ])("status: %s", (_n, content, expected) => {
    if (content === null) rmSync(join(appDir, "deploy.env"), { force: true });
    else writeEnv(content);
    const r = root(["status"]);
    expect(r.code).toBe(0);
    expect(r.out).toContain(`app_tag=${expected}\n`);
    if (expected === "none" || expected === "invalid") expect(r.out).toContain("image_present=unknown\n");
  });

  describe("runs", () => {
    beforeEach(() => {
      isoJournal = true;
    });
    afterEach(() => {
      isoJournal = false;
    });
    const TS_RE = /^\d{4}-\d{2}-\d{2}T[0-9:]{8}[+-][0-9:]{4,5} /gm;
    // the journal time prefix is asserted by its own rows; the other rows compare the lines without it
    const runs = () => {
      const r = root(["runs"]);
      return { ...r, raw: r.out, out: r.out.replace(TS_RE, "") };
    };
    const TIMERS = ["ai-digest-daily.timer", "ai-digest-friday.timer", "ai-digest-check.timer", "ai-digest-backup.timer", "ai-digest-tuesday.timer"];

    it("is in the help list and rejects arguments with exit 2", () => {
      expect(root(["help"]).out).toContain("  runs ");
      expect(root(["runs", "x"]).code).toBe(2);
      expect(root(["runs", "--all"]).code).toBe(2);
    });

    it("runs fixed argv only: systemctl show per timer and one journalctl on the wrapper tag", () => {
      const r = runs();
      expect(r.code).toBe(0);
      const dry = r.err.split("\n").filter((l) => l.startsWith("DRY:"));
      expect(dry).toEqual([
        ...TIMERS.map((t) => `DRY: systemctl show ${t} --property=UnitFileState\\,ActiveState\\,NextElapseUSecRealtime\\,LastTriggerUSec`), // printf %q escapes the commas
        "DRY: journalctl -t ai-digest-run --since -14d -o short-iso --no-pager",
        "DRY: journalctl -t ai-digest-portal --since -14d -o short-iso --no-pager",
        "DRY: journalctl -t ad-backup --since -14d -o short-iso --no-pager",
      ]);
    });

    it("prints timer state lines and only wrapper run: lines; engine output and control characters are dropped", () => {
      stub(
        "systemctl",
        [
          'echo "UnitFileState=enabled"',
          'echo "ActiveState=active"',
          'echo "NextElapseUSecRealtime=Fri 2026-11-13 06:00:00 CET"',
          'echo "LastTriggerUSec=n/a"',
        ].join("\n"),
      );
      stub(
        "journalctl",
        [
          'echo "run: mode=daily app_tag=abc start"',
          'echo "run: error=SECRET-LOOKING raw engine text"',
          'echo "fetch: channels=3 ok=3"',
          'printf \'run: mode=friday step=send exit=0 \\033[31mred\\001\\n\'',
          'echo "  run: mode=check indented"',
          'echo "run: mode=alert unit=ai-digest-daily.service"',
          'echo "run: mode=backup published=ai-digest-20261112T023000Z kept=1"',
          'echo "run: mode=bogus x"',
        ].join("\n"),
      );
      const r = runs();
      installSystemctl();
      rmSync(join(stubBin, "journalctl"));
      expect(r.code).toBe(0);
      const lines = r.out.split("\n").filter(Boolean);
      expect(lines.slice(0, 5)).toEqual(
        TIMERS.map((t) => `timer=${t} enabled=enabled active=active next=Fri 2026-11-13 06:00:00 CET last=n/a`),
      );
      expect(lines.slice(5)).toEqual([
        "run: mode=daily app_tag=abc start",
        "run: mode=friday step=send exit=0 [31mred",
        "run: mode=alert unit=ai-digest-daily.service",
        "run: mode=backup published=ai-digest-20261112T023000Z kept=1",
      ]);
      expect(r.out).not.toContain("SECRET-LOOKING");
      expect(r.out).not.toContain("fetch:");
      expect(r.out).not.toMatch(/[\x00-\x09\x0b-\x1f]/);
    });

    it("caps each line at 300 characters and keeps only the last 40 daily lines", () => {
      stub(
        "journalctl",
        'for i in $(seq 1 50); do echo "run: mode=daily n=$i"; done\necho "run: mode=daily $(printf \'x%.0s\' $(seq 1 400))"',
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const runLines = r.out.split("\n").filter((l) => l.startsWith("run: "));
      expect(runLines).toHaveLength(40);
      expect(runLines[0]).toBe("run: mode=daily n=12");
      // the cut is 330 over the whole line (time prefix included), so the message keeps its 300
      const rawLines = r.raw.split("\n").filter((l) => / run: mode=daily /.test(l));
      expect(rawLines.every((l) => l.length <= 330)).toBe(true);
      expect(Math.max(...rawLines.map((l) => l.length))).toBe(330);
    });

    it("daily keeps 40 and check 60 of 60 numbered lines, the daily timer lines included (daily-guardian OB-250)", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-run ]; then',
          '  for i in $(seq 1 60); do echo "run: mode=daily n=$i"; echo "run: mode=check n=$i"; done',
          '  echo "run: mode=daily timer=ai-digest-check.timer enabled=enabled active=active"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n");
      const count = (mode: string) => lines.filter((l) => l.startsWith(`run: mode=${mode} `)).length;
      expect([count("daily"), count("check")]).toEqual([40, 60]);
      expect(r.out).toContain("run: mode=daily timer=ai-digest-check.timer enabled=enabled active=active\n");
      expect(r.out).toContain("run: mode=check n=1\n");
      expect(r.out).toContain("run: mode=daily n=22\n");
      expect(r.out).not.toContain("run: mode=daily n=21\n");
    });

    it("keeps a tail per mode (daily 40, check 60, friday 12, backup 8, alert 6): a busy daily mode does not push the others out", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-run ]; then',
          '  echo "run: mode=friday n=1"',
          '  echo "run: mode=backup n=1"',
          '  echo "run: mode=alert n=1"',
          '  for i in $(seq 1 30); do echo "run: mode=daily n=$i"; echo "run: mode=check n=$i"; done',
          '  for i in $(seq 2 9); do echo "run: mode=friday n=$i"; echo "run: mode=backup n=$i"; echo "run: mode=alert n=$i"; done',
          '  echo "run: mode=backup n=10"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const count = (mode: string) => r.out.split("\n").filter((l) => l.startsWith(`run: mode=${mode} `)).length;
      expect([count("daily"), count("check"), count("friday"), count("backup"), count("alert")]).toEqual([30, 30, 9, 8, 6]);
      expect(r.out).toContain("run: mode=daily n=30\n");
      expect(r.out).toContain("run: mode=backup n=10\n");
      expect(r.out).toContain("run: mode=friday n=1\n");
    });

    it("keeps a tuesday tail of 12 beside friday's: a busy friday mode does not push the Tuesday lines out", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-run ]; then',
          '  for i in $(seq 1 15); do echo "run: mode=tuesday n=$i"; done',
          '  for i in $(seq 1 15); do echo "run: mode=friday n=$i"; done',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const count = (mode: string) => r.out.split("\n").filter((l) => l.startsWith(`run: mode=${mode} `)).length;
      expect([count("tuesday"), count("friday")]).toEqual([12, 12]);
      expect(r.out).toContain("run: mode=tuesday n=15\n");
      expect(r.out).not.toContain("run: mode=tuesday n=3\n");
    });

    it("keeps a newsletter tail of 18 beside the others", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-run ]; then',
          '  for i in $(seq 1 22); do echo "run: mode=newsletter n=$i"; done',
          '  for i in $(seq 1 15); do echo "run: mode=friday n=$i"; done',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const count = (mode: string) => r.out.split("\n").filter((l) => l.startsWith(`run: mode=${mode} `)).length;
      expect([count("newsletter"), count("friday")]).toEqual([18, 12]);
      expect(r.out).toContain("run: mode=newsletter n=22\n");
      expect(r.out).toContain("run: mode=newsletter n=5\n");
      expect(r.out).not.toContain("run: mode=newsletter n=4\n");
    });

    it("keeps daily 40 and friday 12 lines (two Fridays of 6 lines, about three days of dailies)", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-run ]; then',
          '  for i in $(seq 1 50); do echo "run: mode=daily n=$i"; done',
          '  for i in $(seq 1 15); do echo "run: mode=friday n=$i"; done',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const count = (mode: string) => r.out.split("\n").filter((l) => l.startsWith(`run: mode=${mode} `)).length;
      expect([count("daily"), count("friday")]).toEqual([40, 12]);
      expect(r.out).toContain("run: mode=friday n=15\n");
      expect(r.out).not.toContain("run: mode=friday n=3\n");
    });

    it("a burst of client_error lines cannot push the other portal lines out: last 20 others, then last 10 client_error", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  for i in 1 2 3 4 5; do echo "portal: request_error route=render path=/x digest=d$i | TypeError"; done',
          '  for i in $(seq 1 30); do echo "portal: client_error kind=global route=/ name=Error digest=n$i caller=anon"; done',
          '  echo "portal: client_error=capped caller=anon"',
          '  echo "portal: client_error=refused reason=bad_request cause=bad_body caller=anon"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n").filter((l) => l.startsWith("portal: "));
      expect(lines.filter((l) => l.startsWith("portal: request_error"))).toHaveLength(5);
      const ce = lines.filter((l) => l.startsWith("portal: client_error"));
      expect(ce).toHaveLength(10);
      expect(ce.slice(-2)).toEqual(["portal: client_error=capped caller=anon", "portal: client_error=refused reason=bad_request cause=bad_body caller=anon"]);
      expect(lines.findIndex((l) => l.startsWith("portal: client_error"))).toBeGreaterThan(4);
    });

    it("an empty portal journal adds no blank line to the split tail", () => {
      stub("journalctl", ['if [ "$2" = ai-digest-run ]; then', '  echo "run: mode=daily n=1"', "fi"].join("\n"));
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      expect(r.code).toBe(0);
      expect(r.out).not.toMatch(/\n\n/);
      expect(r.out.split("\n").slice(0, -1).every((l) => l !== "")).toBe(true);
    });

    it("keeps a manual run line in its own tail of 10 when 45 daily lines follow it", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-run ]; then',
          '  echo "run: mode=manual kind=fetch id=1700000000-0123456789abcdef0123456789abcdef refused reason=cooldown"',
          '  for i in $(seq 1 45); do echo "run: mode=daily n=$i"; done',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      expect(r.out).toContain("run: mode=manual kind=fetch id=1700000000-0123456789abcdef0123456789abcdef refused reason=cooldown\n");
      expect(r.out.split("\n").filter((l) => l.startsWith("run: mode=daily ")).length).toBe(40);
      const lines = r.out.split("\n");
      expect(lines.findIndex((l) => l.startsWith("run: mode=manual "))).toBeLessThan(lines.findIndex((l) => l.startsWith("run: mode=daily ")));
    });

    it("passes the portal's manual_request and run_active= lines; any other docker: line prints docker: other", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  echo "portal: manual_request kind=fetch result=ok"',
          '  echo "portal: run_active=stale mode=daily"',
          '  echo "docker: invalid ref: x"',
          '  echo "docker: Error response from daemon: secret/path"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      expect(r.out).toContain("portal: manual_request kind=fetch result=ok\n");
      expect(r.out).toContain("portal: run_active=stale mode=daily\n");
      expect(r.out).toContain("docker: other\n");
      expect(r.out).toContain("docker: Error response from daemon\n");
      expect(r.out).not.toContain("invalid ref");
      expect(r.out).not.toContain("secret/path");
    });

    it("keeps the portal's client_error lines and cuts free text after ` |`", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  echo "portal: client_error kind=boundary route=/items/[id] name=TypeError digest=abc caller=owner"',
          '  echo "portal: client_error=capped caller=anon"',
          '  echo "portal: client_error=refused reason=bad_request cause=bad_body caller=anon"',
          '  echo "portal: client_error kind=global route=/ name=Error digest=none caller=anon | secret text here"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n").filter((l) => l.startsWith("portal: client_error"));
      expect(lines).toEqual([
        "portal: client_error kind=boundary route=/items/[id] name=TypeError digest=abc caller=owner",
        "portal: client_error=capped caller=anon",
        "portal: client_error=refused reason=bad_request cause=bad_body caller=anon",
        "portal: client_error kind=global route=/ name=Error digest=none caller=anon",
      ]);
      expect(r.out).not.toContain("secret text");
    });

    it("shows the portal's db, source and request error lines and the portal run line; free text after ` |` passes only as a name and code", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  echo "portal: engine_db=unavailable code=SQLITE_BUSY"',
          '  echo "portal: runs_db=missing"',
          '  echo "portal: sources=invalid"',
          '  echo "portal: source_add result=added kind=blog"',
          '  echo "portal: source_add result=blocked kind=blog | Error: https://internal.example/feed"',
          '  echo "portal: source_remove result=removed"',
          '  echo "portal: request_error route=render path=/items/[id] digest=abc | TypeError"',
          '  echo "portal: db=error | TypeError SQLITE_BUSY"',
          '  echo "portal: db=error | Error: connect to smtp.example.org"',
          '  echo "portal: db=error | Error"',
          '  echo "run: mode=portal tag=abc start"',
          '  echo "run: mode=portal tag=abc | secret text"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n").filter((l) => /^(portal|run): /.test(l));
      expect(lines).toEqual([
        "portal: engine_db=unavailable code=SQLITE_BUSY",
        "portal: runs_db=missing",
        "portal: sources=invalid",
        "portal: source_add result=added kind=blog",
        "portal: source_add result=blocked kind=blog",
        "portal: source_remove result=removed",
        "portal: request_error route=render path=/items/[id] digest=abc | TypeError",
        "portal: db=error | TypeError SQLITE_BUSY",
        "portal: db=error",
        "portal: db=error | Error",
        "run: mode=portal tag=abc start",
        "run: mode=portal tag=abc",
      ]);
      expect(r.out).not.toContain("smtp.example.org");
      expect(r.out).not.toContain("secret text");
    });

    it("keeps the chat and share portal words, cuts their free text and drops an unknown word", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  echo "portal: chat_turn=complete reason=none"',
          '  echo "portal: chat_turn=refused reason=unavailable"',
          '  echo "portal: chat_db=error | Error DB_TOO_NEW"',
          '  echo "portal: share_generate=complete reason=none"',
          '  echo "portal: share_send=sent recipients=2"',
          '  echo "portal: share_send=failed recipients=2 | Error: ala@example.org subject"',
          '  echo "portal: share_db=error | TypeError SQLITE_BUSY"',
          '  echo "portal: settings_save=ok kind=prompt"',
          '  echo "portal: settings_save=ok kind=recipients_default"',
          '  echo "portal: test_mail=sent recipients=2"',
          '  echo "portal: test_mail=failed recipients=2 smtp=550 | Error: ala@example.org body"',
          '  echo "portal: sources=error | Error DB_TOO_NEW"',
          '  echo "portal: prompt_image=missing | Error ENOENT"',
          '  echo "portal: settings_preview=paused reason=limit limit_type=five_hour until=2026-11-17T12:00:00.000Z cause=rejected"',
          '  echo "portal: settings_db=error | Error DB_TOO_NEW"',
          '  echo "portal: settings_preview=failed reason=error | Error: ala@example.org prompt"',
          '  echo "portal: usage_db=error | Error DB_TOO_NEW"',
          '  echo "portal: usage_db=error | Error: ala@example.org prompt"',
          '  echo "portal: plan_db=error | SqliteError SQLITE_FULL"',
          '  echo "portal: plan_db=error | Error: ala@example.org prompt"',
          '  echo "portal: guests_db=error op=session | SqliteError SQLITE_BUSY"',
          '  echo "portal: editions_db=error | Error DB_TOO_NEW"',
          '  echo "portal: settings_other=1"',
          '  echo "portal: chat_secret=anna@example.org"',
          '  echo "portal: share_other=1"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n").filter((l) => /^portal: /.test(l));
      expect(lines).toEqual([
        // the tail keeps the last 20 portal lines: the two chat_turn lines fell out of the window when guests_db/editions_db joined
        "portal: chat_db=error | Error DB_TOO_NEW",
        "portal: share_generate=complete reason=none",
        "portal: share_send=sent recipients=2",
        "portal: share_send=failed recipients=2",
        "portal: share_db=error | TypeError SQLITE_BUSY",
        "portal: settings_save=ok kind=prompt",
        "portal: settings_save=ok kind=recipients_default",
        "portal: test_mail=sent recipients=2",
        "portal: test_mail=failed recipients=2 smtp=550",
        "portal: sources=error | Error DB_TOO_NEW",
        "portal: prompt_image=missing | Error ENOENT",
        "portal: settings_preview=paused reason=limit limit_type=five_hour until=2026-11-17T12:00:00.000Z cause=rejected",
        "portal: settings_db=error | Error DB_TOO_NEW",
        "portal: settings_preview=failed reason=error",
        "portal: usage_db=error | Error DB_TOO_NEW",
        "portal: usage_db=error",
        "portal: plan_db=error | SqliteError SQLITE_FULL",
        "portal: plan_db=error",
        "portal: guests_db=error op=session | SqliteError SQLITE_BUSY",
        "portal: editions_db=error | Error DB_TOO_NEW",
      ]);
      expect(r.out).not.toContain("example.org");
    });

    it("keeps the guest_admin portal word, cuts its free text and never prints an address", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  echo "portal: guest_admin=invite result=failed smtp=550 | Error: ala@example.org prompt"',
          '  echo "portal: guest_admin=disable result=ok"',
          '  echo "portal: guest_other=1"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n").filter((l) => /^portal: /.test(l));
      expect(lines).toEqual(["portal: guest_admin=invite result=failed smtp=550", "portal: guest_admin=disable result=ok"]);
      expect(r.out).not.toContain("example.org");
    });

    it("keeps the five newsletter words, cuts their free text and never prints an address", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  echo "portal: newsletter_signup=accepted"',
          '  echo "portal: newsletter_signup=failed smtp=421 | Error: ala@example.org prompt"',
          '  echo "portal: newsletter_confirm=ok"',
          '  echo "portal: newsletter_unsubscribe=unknown"',
          '  echo "portal: newsletter_admin=remove result=ok"',
          '  echo "portal: newsletter_db=error | SqliteError SQLITE_BUSY"',
          '  echo "portal: newsletter_other=1"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n").filter((l) => /^portal: /.test(l));
      expect(lines).toEqual([
        "portal: newsletter_signup=accepted",
        "portal: newsletter_signup=failed smtp=421",
        "portal: newsletter_confirm=ok",
        "portal: newsletter_unsubscribe=unknown",
        "portal: newsletter_admin=remove result=ok",
        "portal: newsletter_db=error | SqliteError SQLITE_BUSY",
      ]);
      expect(r.out).not.toContain("example.org");
    });

    it("keeps the tester_request word, cuts its free text and never prints an address", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  echo "portal: tester_request=accepted"',
          '  echo "portal: tester_request=failed smtp=550 stage=rcpt | Error EENVELOPE"',
          '  echo "portal: tester_request=uncertain stage=conn | Error: ala@example.org prompt"',
          '  echo "portal: tester_other=1"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n").filter((l) => /^portal: /.test(l));
      expect(lines).toEqual([
        "portal: tester_request=accepted",
        "portal: tester_request=failed smtp=550 stage=rcpt | Error EENVELOPE",
        "portal: tester_request=uncertain stage=conn",
      ]);
      expect(r.out).not.toContain("example.org");
    });

    it("keeps the four demo words (request, sample, admin, db), cuts free text and never prints an address", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  echo "portal: demo_request=accepted"',
          '  echo "portal: demo_sample=failed smtp=550 stage=rcpt | Error: ala@example.org prompt"',
          '  echo "portal: demo_admin=remove result=ok"',
          '  echo "portal: demo_db=error op=session | SqliteError SQLITE_BUSY"',
          '  echo "portal: demo_other=1"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n").filter((l) => /^portal: /.test(l));
      expect(lines).toEqual([
        "portal: demo_request=accepted",
        "portal: demo_sample=failed smtp=550 stage=rcpt",
        "portal: demo_admin=remove result=ok",
        "portal: demo_db=error op=session | SqliteError SQLITE_BUSY",
      ]);
      expect(r.out).not.toContain("example.org");
    });

    it("reduces a docker: line to a fixed head and a ⨯ line to the error name, never a message or path", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  echo "docker: Error response from daemon: invalid mount path /opt/ai-digest/secret/dir"',
          '  echo "docker: no colon here"',
          '  echo " ⨯ TypeError: Cannot read /srv/engine/data/x"',
          '  echo " ⨯ 12345 not a name"',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      expect(r.out).toContain("docker: Error response from daemon\n");
      expect(r.out).toContain(" ⨯ TypeError\n");
      expect(r.out).not.toContain("/opt/ai-digest/secret");
      expect(r.out).not.toContain("/srv/engine");
      expect(r.out).not.toContain("not a name");
      expect(r.out).not.toContain("no colon here");
    });

    it("prints only `pull: (list|get|ack|store)` lines from the ad-backup tag, last 10, never a rejected line", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ad-backup ]; then',
          '  for i in $(seq 1 12); do echo "pull: list n=$i"; done',
          '  echo "rejected user=ad-backup reason=unknown command command=evil"',
          '  echo "pull: get name=ai-digest-20261112T023000Z rc=0"',
          '  echo "pull: ack failed step=mktemp"',
          '  echo "pull: store missing verb=list"',
          '  echo "pull: other x"',
          '  printf \'pull: ack name=x \\033[31mred\\001\\n\'',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const pull = r.out.split("\n").filter((l) => l.startsWith("pull: ") || l.startsWith("rejected"));
      expect(pull).toHaveLength(10);
      expect(pull.every((l) => l.startsWith("pull: "))).toBe(true);
      expect(pull.slice(-4)).toEqual([
        "pull: get name=ai-digest-20261112T023000Z rc=0",
        "pull: ack failed step=mktemp",
        "pull: store missing verb=list",
        "pull: ack name=x [31mred",
      ]);
      expect(r.out).not.toContain("rejected");
      expect(r.out).not.toContain("pull: other");
    });

    it("prints the portal: lines of the portal tag, cut at ` |`, last 20, dropping other lines", () => {
      stub(
        "journalctl",
        [
          'if [ "$2" = ai-digest-portal ]; then',
          '  for i in $(seq 1 22); do echo "portal: login_link n=$i"; done',
          '  echo "portal: start tag=abc config=ok"',
          '  echo "portal: config missing or invalid: PORTAL_LOGIN_EMAIL | Error: free-text-from-the-engine"',
          '  echo "portal: stopped exit=137 oom=false health_streak=3 result=exit-code"',
          '  echo "portal: other x"',
          '  echo "GET /api/health 200"',
          '  echo "  portal: start indented"',
          '  printf \'portal: logout \\033[31mred\\001\\n\'',
          'fi',
        ].join("\n"),
      );
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const lines = r.out.split("\n").filter((l) => l.startsWith("portal: "));
      expect(lines).toHaveLength(20);
      expect(lines.slice(-3)).toEqual([
        "portal: config missing or invalid: PORTAL_LOGIN_EMAIL",
        "portal: stopped exit=137 oom=false health_streak=3 result=exit-code",
        "portal: logout [31mred",
      ]);
      expect(r.out).not.toContain("free-text-from-the-engine");
      expect(r.out).not.toContain("portal: other");
      expect(r.out).not.toContain("GET /api");
      expect(r.out).not.toMatch(/[\x00-\x09\x0b-\x1f]/);
    });

    it("every journal line starts with its ISO time, in both offset spellings and with or without a pid", () => {
      stub("journalctl", [
        'case "$2" in',
        '  ai-digest-run) echo "run: mode=daily app_tag=abc start" ;;',
        '  ai-digest-portal) echo "portal: manual_request kind=fetch result=ok" ;;',
        '  ad-backup) echo "pull: list n=1" ;;',
        "esac",
      ].join("\n"));
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      expect(r.raw).toContain("2026-11-13T05:00:00+0100 run: mode=daily app_tag=abc start\n");
      expect(r.raw).toContain("2026-11-13T05:00:00+0100 portal: manual_request kind=fetch result=ok\n");
      expect(r.raw).toContain("2026-11-13T05:00:00+01:00 pull: list n=1\n");
      expect(r.raw).not.toContain("host-name");
    });

    it("drops a boot marker and any line whose host prefix was not normalised; the host name is never printed", () => {
      isoJournal = false; // these stubs print the raw journal lines themselves
      stub("journalctl", [
        'echo "-- Boot 0123abcd --"',
        'echo "-- No entries --"',
        'echo "2026-11-13T05:00:00+0100 host-name two words[7]: run: mode=daily x"',
        'echo "2026-11-13T05:00:00 host-name ai-digest-run[1]: run: mode=daily nozone"',
        'echo "Nov 13 05:00:00 host-name ai-digest-run[1]: run: mode=daily classic"',
        'echo "host-name ai-digest-run[1]: run: mode=daily nostamp"',
        'echo "2026-11-13T05:00:00+0100 host-name ai-digest-run[1]: run: mode=daily ok"',
      ].join("\n"));
      const r = root(["runs"]);
      rmSync(join(stubBin, "journalctl"));
      expect(r.out).toContain("2026-11-13T05:00:00+0100 run: mode=daily ok\n");
      expect(r.out).not.toContain("host-name");
      expect(r.out).not.toContain("Boot");
      expect(r.out).not.toContain("classic");
      expect(r.out.split("\n").filter((l) => l.includes("mode=daily"))).toHaveLength(1);
    });

    it("an unprefixed (-o cat) wrapper line is dropped, never printed", () => {
      isoJournal = false;
      stub("journalctl", 'echo "run: mode=daily raw"\necho "portal: start config=ok"\necho "pull: list n=1"');
      const r = root(["runs"]);
      rmSync(join(stubBin, "journalctl"));
      expect(r.out).not.toContain("mode=daily raw");
      expect(r.out).not.toContain("portal: start");
      expect(r.out).not.toContain("pull: list");
    });

    it("keeps the time prefix on the docker, error-name and portal lines and shows portal: chat_fake=refused", () => {
      stub("journalctl", [
        'if [ "$2" = ai-digest-portal ]; then',
        '  echo "portal: chat_fake=refused"',
        '  echo "portal: chat_fake=refused | Error: leaked text"',
        '  echo "docker: Error response from daemon: secret"',
        '  echo " ⨯ TypeError: secret"',
        "fi",
      ].join("\n"));
      const r = runs();
      rmSync(join(stubBin, "journalctl"));
      const T = "2026-11-13T05:00:00+0100 ";
      expect(r.raw).toContain(`${T}portal: chat_fake=refused\n`);
      expect(r.raw).toContain(`${T}docker: Error response from daemon\n`);
      expect(r.raw).toContain(`${T} ⨯ TypeError\n`);
      expect(r.out).not.toContain("leaked text");
      expect(r.out).not.toContain("secret");
    });

    it("without systemd tools every timer reads unknown and the exit is 0", () => {
      const r = runs();
      expect(r.code).toBe(0);
      expect(r.out).toContain("timer=ai-digest-daily.timer enabled=unknown active=unknown next=unknown last=unknown\n");
    });
  });

  describe("probe-transcripts", () => {
    const unescape = (t: string) => t.replace(/\\/g, "");
    const HARDENED =
      "--read-only --tmpfs /tmp:rw,exec,nosuid,nodev,size=256m --cap-drop ALL --security-opt no-new-privileges";
    const RUN_TAIL = `--memory 1g --pids-limit 256`;
    const IMAGE_REF = `ghcr.io/vince307/ai-digest:${SHA}`;
    const SUMMARIES = "summary mechanism=youtube-transcript ok=1 blocked=0 error=3\nsummary mechanism=yt-dlp ok=0 blocked=4 error=0";
    const PROXY_FILE = () => join(appDir, "transcript-proxy");
    const withProxy = (value: string, mode = 0o600) => {
      writeFileSync(PROXY_FILE(), value, { mode });
      chmodSync(PROXY_FILE(), mode);
    };
    const leftovers = () => readdirSync(appDir).filter((n) => n.startsWith(".probe-env.") || n.startsWith(".probe-out."));

    it("without a proxy file runs the pinned hardened container, nothing else added", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"]);
      const err = unescape(r.err);
      expect(r.code).toBe(0);
      expect(r.out).toBe(`app_tag=${SHA}\nproxy_file=none\n`);
      expect(err).toContain("DRY: docker image inspect");
      expect(err).toContain(
        `DRY: timeout --kill-after=10 900 docker run --rm --name ad-ops-probe --pull never ${HARDENED} ${RUN_TAIL} ${IMAGE_REF} probe-transcripts\n`,
      );
      for (const bad of [" -v ", "--env-file", " -e ", "--privileged", "--network host"]) {
        expect(err).not.toContain(bad);
      }
    });

    it.each([
      ["a tailnet address", "http://100.64.0.1:8888"],
      ["the top of the tailnet range with a slash", "http://100.127.255.254:3128/"],
      ["a DNS name with credentials", "http://user:pass@proxy.example.com:8080"],
    ])("with a valid proxy file (%s) hands it to the container only through --env-file", (_n, value) => {
      writeEnv(`APP_TAG=${SHA}\n`);
      withProxy(`${value}\n`);
      const copy = join(dir, "envfile-copy");
      const r = root(["probe-transcripts"], { STUB_ENVFILE_COPY: copy });
      const err = unescape(r.err);
      expect(r.code).toBe(0);
      expect(r.out).toBe(`app_tag=${SHA}\nproxy_file=set\n`);
      const m = /--env-file (\S+) /.exec(err);
      expect(m).not.toBeNull();
      expect(m![1].startsWith(`${appDir}/`)).toBe(true);
      expect(err).toContain(
        `--memory 1g --pids-limit 256 --env-file ${m![1]} ${IMAGE_REF} probe-transcripts\n`,
      );
      expect(readFileSync(copy, "utf8")).toBe(
        `HTTPS_PROXY=${value}\nHTTP_PROXY=${value}\nNO_PROXY=localhost,127.0.0.1\nNODE_USE_ENV_PROXY=1\nNODE_OPTIONS=--disable-warning=UNDICI-EHPA\n`,
      );
      expect(readFileSync(`${copy}.mode`, "utf8").trim()).toBe("-rw-------");
      expect(existsSync(m![1])).toBe(false);
      expect(leftovers()).toEqual([]);
      // The cleanup runs from the one EXIT trap, so the audit result line is still written.
      expect(r.err).toContain("AUDIT: result exit=0 probe-transcripts");
      // The value (credentials and address) appears nowhere the caller or the log can see.
      const everything = r.out + r.err + readFileSync(log, "utf8");
      expect(everything).not.toContain("pass");
      expect(everything).not.toMatch(/100\.(64\.0\.1|127\.255)|proxy\.example\.com|:8888|:3128|:8080/);
      expect(everything).not.toContain(" -e ");
    });

    it.each([
      ["a symlink", "symlink"],
      ["a directory", "not a regular file"],
      ["mode 0644", "group/other access"],
      ["mode 0640", "group/other access"],
      ["two lines", "not one line"],
      ["an empty file", "not one line"],
      ["an https proxy", "bad value"],
      ["a private address", "bad value"],
      ["an address just above the tailnet range", "bad value"],
      ["a public address", "bad value"],
      ["port 0", "bad value"],
      ["port 65536", "bad value"],
      ["a port with a leading zero", "bad value"],
      ["a percent sign in the credentials", "bad value"],
      ["a path", "bad value"],
      ["trailing spaces", "bad value"],
      ["a single-label host", "bad value"],
    ])("refuses %s with exit 3 before docker, without printing the value", (name, reason) => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const secret = "s3cretvalue";
      const good = "http://100.64.0.1:8888\n";
      const target = join(dir, "real-proxy-file");
      switch (name) {
        case "a symlink":
          writeFileSync(target, good, { mode: 0o600 });
          symlinkSync(target, PROXY_FILE());
          break;
        case "a directory":
          mkdirSync(PROXY_FILE());
          break;
        case "mode 0644":
          withProxy(good, 0o644);
          break;
        case "mode 0640":
          withProxy(good, 0o640);
          break;
        case "two lines":
          withProxy(`${good}${good}`);
          break;
        case "an empty file":
          withProxy("");
          break;
        case "an https proxy":
          withProxy(`https://u:${secret}@100.64.0.1:8888\n`);
          break;
        case "a private address":
          withProxy("http://10.0.0.1:8888\n");
          break;
        case "an address just above the tailnet range":
          withProxy("http://100.128.0.1:8888\n");
          break;
        case "a public address":
          withProxy("http://1.2.3.4:80\n");
          break;
        case "port 0":
          withProxy("http://100.64.0.1:0\n");
          break;
        case "port 65536":
          withProxy("http://100.64.0.1:65536\n");
          break;
        case "a port with a leading zero":
          withProxy("http://100.64.0.1:080\n");
          break;
        case "a percent sign in the credentials":
          withProxy(`http://u:${secret}%41@proxy.example.com:8080\n`);
          break;
        case "a path":
          withProxy("http://100.64.0.1:8888/x\n");
          break;
        case "trailing spaces":
          withProxy("http://100.64.0.1:8888  \n");
          break;
        case "a single-label host":
          withProxy("http://proxy:8888\n");
          break;
        default:
          throw new Error(name);
      }
      const r = root(["probe-transcripts"]);
      expect(r.code).toBe(3);
      expect(r.err).toContain(`probe-transcripts: invalid ${appDir}/transcript-proxy (${reason}; deploy/README.md § 14)`);
      expect(readFileSync(log, "utf8")).not.toContain("DOCKER");
      expect(r.out + r.err).not.toContain(secret);
      expect(r.out + r.err).not.toMatch(/100\.64\.0\.1|10\.0\.0\.1|1\.2\.3\.4/);
    });

    it.each([
      ["no deploy.env", null],
      ["invalid tag", "APP_TAG=bad;tag\n"],
    ])("exits 3 before docker with %s", (_n, content) => {
      if (content === null) rmSync(join(appDir, "deploy.env"), { force: true });
      else writeEnv(content);
      const r = root(["probe-transcripts"]);
      expect(r.code).toBe(3);
      expect(r.err).toContain("APP_TAG");
      expect(r.err).toContain("deploy/README.md § 6");
      expect(readFileSync(log, "utf8")).not.toContain("DOCKER");
    });

    it("exits 3 with 'pull it' when the image is not present, without docker run", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], {
        STUB_DOCKER_EXIT: "1",
        STUB_DOCKER_STDERR: "Error response from daemon: No such image: x",
      });
      expect(r.code).toBe(3);
      expect(r.err).toContain("not present");
      expect(r.err).toContain("pull it");
      expect(readFileSync(log, "utf8")).not.toContain("DOCKER run");
    });

    it("exits 3 with the docker error when the daemon fails, without docker run", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], {
        STUB_DOCKER_EXIT: "1",
        STUB_DOCKER_STDERR: "Cannot connect to the Docker daemon at unix:///var/run/docker.sock",
      });
      expect(r.code).toBe(3);
      expect(r.err).toContain("docker error: Cannot connect to the Docker daemon");
      expect(r.err).not.toContain("not present");
      expect(readFileSync(log, "utf8")).not.toContain("DOCKER run");
    });

    it("exits 3 when another probe holds the lock, without docker run", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], { STUB_FLOCK_EXIT: "1" });
      expect(r.code).toBe(3);
      expect(r.err).toContain("another probe is running");
      expect(readFileSync(log, "utf8")).not.toContain("DOCKER run");
    });

    it("never removes the lock file and removes stale temp files under the lock", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      writeFileSync(join(appDir, ".probe-env.x"), "HTTPS_PROXY=stale\n");
      writeFileSync(join(appDir, ".probe-out.y"), "stale\n");
      const r = root(["probe-transcripts"]);
      expect(r.code).toBe(0);
      expect(existsSync(join(appDir, ".probe.lock"))).toBe(true);
      expect(leftovers()).toEqual([]);
      const lines = readFileSync(log, "utf8").split("\n");
      expect(lines.some((l) => l.startsWith("FLOCK -n"))).toBe(true);
    });

    it("removes a leftover container before docker run", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      root(["probe-transcripts"]);
      const lines = readFileSync(log, "utf8").split("\n");
      const rm = lines.indexOf("DOCKER rm -f ad-ops-probe");
      const run = lines.findIndex((l) => l.startsWith("DOCKER run"));
      expect(rm).toBeGreaterThanOrEqual(0);
      expect(run).toBeGreaterThan(rm);
    });

    it("container exit 1 with both summary lines is exit 1, output passed through", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], { STUB_DOCKER_RUN_EXIT: "1", STUB_DOCKER_RUN_STDOUT: SUMMARIES });
      expect(r.code).toBe(1);
      expect(r.out).toContain("summary mechanism=youtube-transcript");
      expect(r.out).toContain("summary mechanism=yt-dlp");
      expect(r.err).not.toContain("timed out");
      expect(leftovers()).toEqual([]);
    });

    it("container exit 1 without both summary lines is exit 3", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const none = root(["probe-transcripts"], { STUB_DOCKER_RUN_EXIT: "1" });
      expect(none.code).toBe(3);
      expect(none.err).toContain("without a complete summary");
      const one = root(["probe-transcripts"], {
        STUB_DOCKER_RUN_EXIT: "1",
        STUB_DOCKER_RUN_STDOUT: "summary mechanism=yt-dlp ok=0 blocked=0 error=4",
      });
      expect(one.code).toBe(3);
    });

    it("on timeout 124 removes its own container and exits 3", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], { STUB_TIMEOUT_EXIT: "124" });
      expect(r.code).toBe(3);
      expect(r.err).toContain("timed out after 900 s");
      expect(unescape(r.err)).toContain("DRY: docker rm -f ad-ops-probe");
    });

    it("names exit 137 and exits 3", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], { STUB_DOCKER_RUN_EXIT: "137" });
      expect(r.code).toBe(3);
      expect(r.err).toContain("137");
      expect(r.err).toContain("killed");
    });

    it("names an unexpected container exit code and exits 3", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      const r = root(["probe-transcripts"], { STUB_DOCKER_RUN_EXIT: "125" });
      expect(r.code).toBe(3);
      expect(r.err).toContain("125");
    });

    it("container exit 0 is exit 0", () => {
      writeEnv(`APP_TAG=${SHA}\n`);
      expect(root(["probe-transcripts"], { STUB_DOCKER_RUN_EXIT: "0" }).code).toBe(0);
    });

    it("rejects arguments with exit 2", () => {
      const r = root(["probe-transcripts", "abc"]);
      expect(r.code).toBe(2);
      expect(r.err).toContain("takes no arguments");
      expect(r.err).not.toContain("defined in F-01");
    });
  });

  it("unknown command and extra args exit 2", () => {
    expect(root(["rm"]).code).toBe(2);
    expect(root(["status", "x"]).code).toBe(2);
    expect(root([]).code).toBe(2);
  });

  it("without dry-run as non-root exits 1", () => {
    const r = root(["help"], { AD_OPS_DRY_RUN: "0" });
    // The suite may itself run as root in some CI containers; then the guard cannot fire.
    if (process.getuid?.() !== 0) {
      expect(r.code).toBe(1);
      expect(r.err).toContain("must run as root");
    }
  });
});

describe("status: the manual path unit and the backup keys", () => {
  const keys = (out: string) => Object.fromEntries(out.split("\n").filter((l) => /^(manual_path|backup_|pull_ok)/.test(l)).map((l) => l.split("=", 2) as [string, string]));
  const reqName = (age: number) => `build-digest.${Math.floor(Date.now() / 1000) - age}-0123456789abcdef0123456789abcdef`;
  const writeSpool = (kind: string) => {
    if (kind === "none") return;
    mkdirSync(join(appDir, "manual", "requests"), { recursive: true });
    if (kind === "fresh") writeFileSync(join(appDir, "manual", "requests", reqName(NOT_PICKED_UP_SECONDS - 20)), "");
    if (kind === "orphan") writeFileSync(join(appDir, "manual", "requests", reqName(NOT_PICKED_UP_SECONDS + 30)), "");
  };

  it.each(MANUAL_PATH_FIXTURES)("$name", (fx) => {
    writeSpool(fx.spool);
    const k = keys(root(["status"], { STUB_MP_ENABLED: fx.enabled, STUB_MP_ACTIVE: fx.active, STUB_MP_RESULT: fx.result }).out);
    expect([k.manual_path, k.manual_path_active, k.manual_path_result, k.manual_path_orphan]).toEqual([
      fx.words.path,
      fx.words.active,
      fx.words.result,
      fx.words.orphan,
    ]);
  });

  describe("daily-guardian keys (OB-250): stamp ages and timer words", () => {
    const all = (env: Record<string, string> = {}) =>
      Object.fromEntries(root(["status"], env).out.split("\n").filter((l) => l.includes("=")).map((l) => l.split("=", 2) as [string, string]));
    const stampFile = (name: string, h: number) => {
      writeFileSync(join(appDir, name), `${Math.floor(Date.now() / 1000) - h * 3600}\n`);
      chmodSync(join(appDir, name), 0o600);
    };
    const AGES = ["daily_ok_age", "settings_store_since_age", "record_failed_age", "portal_errors_unknown_since_age"];
    const FILES = ["last-daily-ok", "settings-store-since", "last-record-failed", "portal-errors-unknown-since"];

    it("the four stamps give their age in hours; missing when absent; a symlink is invalid", () => {
      expect(AGES.map((k) => all()[k])).toEqual(["missing", "missing", "missing", "missing"]);
      FILES.forEach((f, i) => stampFile(f, i + 2));
      expect(AGES.map((k) => all()[k])).toEqual(["2h", "3h", "4h", "5h"]);
      for (const f of FILES) {
        rmSync(join(appDir, f));
        symlinkSync("/etc/hostname", join(appDir, f));
      }
      expect(AGES.map((k) => all()[k])).toEqual(["invalid", "invalid", "invalid", "invalid"]);
    });

    it("the three timer words follow systemctl is-enabled; empty is unknown, junk is other", () => {
      const k = all({ STUB_TIMER_daily: "enabled", STUB_TIMER_check: "disabled", STUB_TIMER_friday: "$(id)" });
      expect([k.daily_timer, k.check_timer, k.friday_timer]).toEqual(["enabled", "disabled", "other"]);
      const e = all();
      expect([e.daily_timer, e.check_timer, e.friday_timer]).toEqual(["unknown", "unknown", "unknown"]);
    });

    it("tuesday_timer follows systemctl is-enabled like the others: not installed or empty is unknown, junk is other", () => {
      expect(all({ STUB_TIMER_tuesday: "disabled" }).tuesday_timer).toBe("disabled");
      expect(all({ STUB_TIMER_tuesday: "enabled" }).tuesday_timer).toBe("enabled");
      expect(all().tuesday_timer).toBe("unknown");
      expect(all({ STUB_TIMER_tuesday: "$(id)" }).tuesday_timer).toBe("other");
    });

    it("the new keys come after pull_ok_age, in the documented order", () => {
      const out = root(["status"]).out;
      const order = ["pull_ok_age", ...AGES, "daily_timer", "check_timer", "friday_timer", "tuesday_timer"].map((k) => out.indexOf(`\n${k}=`));
      expect(order.every((v, i) => v > 0 && (i === 0 || v > order[i - 1]!))).toBe(true);
    });
  });

  describe("backup keys", () => {
    const pullStamp = () => join(dir, "pull-stamp");
    const status = (env: Record<string, string> = {}) => keys(root(["status"], { AD_OPS_PULL_STAMP: pullStamp(), ...env }).out);
    const stampFile = (path: string, content: string) => {
      writeFileSync(path, content);
      chmodSync(path, 0o600);
    };
    const hoursAgo = (h: number) => `${Math.floor(Date.now() / 1000) - h * 3600}\n`;
    beforeEach(() => rmSync(pullStamp(), { force: true }));

    it("the timer word follows systemctl", () => {
      expect(status({ STUB_BACKUP_ENABLED: "enabled" }).backup_timer).toBe("enabled");
      expect(status({ STUB_BACKUP_ENABLED: "disabled" }).backup_timer).toBe("disabled");
      expect(status({ STUB_BACKUP_ENABLED: "$(id)" }).backup_timer).toBe("other");
      expect(status().backup_timer).toBe("unknown");
    });

    it("backup_people follows the owner's enable file: disabled, enabled, invalid (group bit, symlink)", () => {
      const f = join(appDir, "backup-people");
      expect(status().backup_people).toBe("disabled");
      writeFileSync(f, "");
      chmodSync(f, 0o600);
      expect(status().backup_people).toBe("enabled");
      chmodSync(f, 0o640);
      expect(status().backup_people).toBe("invalid");
      rmSync(f);
      writeFileSync(join(appDir, "elsewhere"), "");
      chmodSync(join(appDir, "elsewhere"), 0o600);
      symlinkSync(join(appDir, "elsewhere"), f);
      expect(status().backup_people).toBe("invalid");
    });

    it("fresh stamps give their age in hours, no stale verdict", () => {
      stampFile(join(appDir, "last-backup-ok"), hoursAgo(5));
      stampFile(pullStamp(), hoursAgo(100));
      const k = status();
      expect([k.backup_ok_age, k.pull_ok_age]).toEqual(["5h", "100h"]);
    });

    it("missing, symlink, two lines, junk and a future epoch are told apart", () => {
      expect(status().backup_ok_age).toBe("missing");
      symlinkSync("/etc/hostname", join(appDir, "last-backup-ok"));
      expect(status().backup_ok_age).toBe("invalid");
      rmSync(join(appDir, "last-backup-ok"), { force: true });
      stampFile(join(appDir, "last-backup-ok"), hoursAgo(1) + hoursAgo(2));
      expect(status().backup_ok_age).toBe("invalid");
      stampFile(join(appDir, "last-backup-ok"), "soon\n");
      expect(status().backup_ok_age).toBe("invalid");
      stampFile(pullStamp(), `${Math.floor(Date.now() / 1000) + 3600}\n`);
      expect(status().pull_ok_age).toBe("invalid");
    });
  });
});
