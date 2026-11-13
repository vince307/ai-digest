// prod-verify.sh with AD_OPS_SSH pointed at a stub script (canned stdout and exit code). No network.
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const SCRIPT = resolve("scripts/prod-verify.sh");
const SHA = "0123456789abcdef0123456789abcdef01234567";
const OTHER = "fedcba9876543210fedcba9876543210fedcba98";
let dir: string;
let ssh: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "prod-verify-test-"));
  ssh = join(dir, "ssh-stub");
  writeFileSync(ssh, '#!/bin/bash\nprintf "%s" "$STUB_OUT"\nexit "${STUB_RC:-0}"\n');
  chmodSync(ssh, 0o755);
  gitLog = join(dir, "git.log");
  gitStub = join(dir, "git-stub");
  writeFileSync(
    gitStub,
    [
      "#!/bin/bash",
      'echo "$*" >>"$STUB_GIT_LOG"',
      'case "$*" in',
      '  *"^{commit}") [[ "$STUB_GIT_COMMIT" == ok ]] ;;',
      '  *":src/app/api/health/ready/route.ts") [[ "$STUB_GIT_ROUTE" == present ]] ;;',
      "  *) exit 128 ;;",
      "esac",
      "",
    ].join("\n"),
  );
  chmodSync(gitStub, 0o755);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

// Git stub (PROD_VERIFY_GIT): `cat-file -e <want>^{commit}` answers STUB_GIT_COMMIT (ok|missing|fail), `cat-file -e
// <want>:src/app/api/health/ready/route.ts` answers STUB_GIT_ROUTE (present|absent); every call is logged.
let gitStub: string;
let gitLog: string;

function run(args: string[], out = "", rc = 0, extra: Record<string, string> = {}) {
  const r = spawnSync("/bin/bash", [SCRIPT, ...args], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      AD_OPS_SSH: ssh,
      PROD_VERIFY_GIT: gitStub,
      STUB_GIT_LOG: gitLog,
      STUB_GIT_COMMIT: "ok",
      STUB_GIT_ROUTE: "present",
      STUB_OUT: out,
      STUB_RC: String(rc),
      ...extra,
    } as unknown as NodeJS.ProcessEnv,
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const status = (tag: string, present = "yes") => `app_tag=${tag}\nimage=ghcr.io/vince307/ai-digest\nimage_present=${present}\n`;

const portal = (enabled: string, active: string, tag: string, health: string) =>
  `portal=${enabled}\nportal_active=${active}\nportal_tag=${tag}\nportal_health=${health}\n`;

const ready = (v: string, problems: string) => `portal_ready=${v}\nportal_problems=${problems}\n`;
const live = status(SHA) + portal("enabled", "active", SHA, "healthy");

describe("prod-verify.sh portal readiness", () => {
  it("portal_ready=yes: exit 0, no notice", () => {
    const r = run([SHA], live + ready("yes", "none"));
    expect(r.code).toBe(0);
    expect(r.err).not.toContain("portal");
  });
  it("a missing portal_ready line (old ad-ops-root): exit 0 with a notice", () => {
    const r = run([SHA], live);
    expect(r.code).toBe(0);
    expect(r.err).toContain("prod-verify: portal_ready missing");
  });
  it("not enabled: readiness is not read", () => {
    const r = run([SHA], status(SHA) + portal("disabled", "inactive", "none", "none") + ready("no", "SMTP_PASS"));
    expect(r.code).toBe(0);
    expect(r.err).not.toContain("EXTERNAL");
  });
  it("portal_ready=unknown (healthy, on tag, route silent) is the image's fault: exit 1", () => {
    const r = run([SHA], live + ready("unknown", "unknown"));
    expect(r.code).toBe(1);
    expect(r.err).toContain("prod-verify: portal_ready=unknown portal_problems=unknown");
  });
  it.each(["db=MIGRATION_GAP", "db=DB_TOO_NEW", "db=version_mismatch", "db=other", "weird", "SMTP_PASS,db=MIGRATION_GAP", "db=MIGRATION_GAP,SMTP_PASS"])(
    "portal_ready=no with %s: exit 1 (image-attributable wins)",
    (p) => {
      const r = run([SHA], live + ready("no", p));
      expect(r.code).toBe(1);
      expect(r.err).toContain(`prod-verify: portal_ready=no portal_problems=${p}`);
      expect(r.out).not.toContain("EXTERNAL");
    },
  );
  it.each(["PORTAL_LOGIN_EMAIL,SMTP_PASS", "db=SQLITE_CANTOPEN", "db=not_configured", "db=busy", "SMTP_PASS,db=SQLITE_FULL"])(
    "portal_ready=no with only external %s: exit 3 and an EXTERNAL line",
    (p) => {
      const r = run([SHA], live + ready("no", p));
      expect(r.code).toBe(3);
      expect(r.out).toBe(`EXTERNAL: portal_ready=no portal_problems=${p}\n`);
      expect(r.err).toContain("prod-verify: external");
    },
  );
});

describe("prod-verify.sh readiness classification (explicit allowlists)", () => {
  it.each(["db=SQLITE_ERROR", "db=MIGRATION_FAILED", "db=ERR_DLOPEN_FAILED", "db=DB_TOO_NEW", "db=other", "db=SQLITE_NOMEM", "db=EWHATEVER", "SMTP_PASS,db=SQLITE_ERROR"])(
    "image-side %s: exit 1",
    (p) => {
      const r = run([SHA], live + ready("no", p));
      expect(r.code).toBe(1);
      expect(r.out).not.toContain("EXTERNAL");
    },
  );
  it.each([
    "db=SQLITE_CANTOPEN",
    "db=SQLITE_CANTOPEN_ISDIR",
    "db=SQLITE_READONLY",
    "db=SQLITE_READONLY_DIRECTORY",
    "db=SQLITE_FULL",
    "db=SQLITE_IOERR",
    "db=SQLITE_CORRUPT",
    "db=SQLITE_NOTADB",
    "db=SQLITE_PERM",
    "db=EACCES",
    "db=EPERM",
    "db=EROFS",
    "db=ENOSPC",
    "db=EDQUOT",
    "db=EIO",
    "db=ENOENT",
    "db=ENOTDIR",
    "SMTP_PASS,db=EROFS",
  ])("external %s: exit 3", (p) => {
    const r = run([SHA], live + ready("no", p));
    expect(r.code).toBe(3);
    expect(r.out).toBe(`EXTERNAL: portal_ready=no portal_problems=${p}\n`);
  });
});

describe("prod-verify.sh readiness route of an old image (git)", () => {
  const route = `${SHA}:src/app/api/health/ready/route.ts`;
  it.each(["unknown", "unsupported"])("portal_ready=%s and the route absent in <want>: notice, exit 0", (v) => {
    const r = run([SHA], live + ready(v, v === "unknown" ? "unknown" : "none"), 0, { STUB_GIT_ROUTE: "absent" });
    expect(r.code).toBe(0);
    expect(r.err).toContain(`prod-verify: readiness not available in ${SHA} (image predates the readiness route)`);
    expect(r.out).toBe(`prod-verify: ok ${SHA}\n`);
  });
  it.each(["unknown", "unsupported"])("portal_ready=%s and the route present in <want>: exit 1", (v) => {
    const r = run([SHA], live + ready(v, v === "unknown" ? "unknown" : "none"), 0, { STUB_GIT_ROUTE: "present" });
    expect(r.code).toBe(1);
    expect(r.err).toContain(`prod-verify: portal_ready=${v}`);
    expect(readFileSync(gitLog, "utf8")).toContain(route);
  });
  it("the commit unknown to the local repo: exit 5 with the cannot-tell notice, no rollback signal", () => {
    const r = run([SHA], live + ready("unknown", "unknown"), 0, { STUB_GIT_COMMIT: "missing" });
    expect(r.code).toBe(5);
    expect(r.err).toContain(`prod-verify: cannot tell whether ${SHA} ships the readiness route (commit not in the local repo)`);
  });
  it("git itself failing (not a repo, not installed): exit 5", () => {
    const r = run([SHA], live + ready("unsupported", "none"), 0, { STUB_GIT_COMMIT: "fail", PROD_VERIFY_GIT: join(dir, "no-such-git") });
    expect(r.code).toBe(5);
    expect(r.err).toContain("cannot tell whether");
  });
  it("git is asked nothing when readiness is yes or a real fault", () => {
    rmSync(gitLog, { force: true });
    run([SHA], live + ready("yes", "none"));
    run([SHA], live + ready("no", "db=EACCES"));
    expect(existsSync(gitLog)).toBe(false);
  });
});

describe("prod-verify.sh portal rule", () => {
  it("old ad-ops without portal lines: exit 0 with the not-enabled notice (production before the reinstall)", () => {
    const r = run([SHA], status(SHA));
    expect(r.code).toBe(0);
    expect(r.out).toBe(`prod-verify: ok ${SHA}\n`);
    expect(r.err).toContain("prod-verify: portal not enabled (portal=missing)");
  });
  it.each(["disabled", "not-found", "other"])("portal=%s: exit 0 with the notice", (v) => {
    const r = run([SHA], status(SHA) + portal(v, "inactive", "none", "none"));
    expect(r.code).toBe(0);
    expect(r.err).toContain(`prod-verify: portal not enabled (portal=${v})`);
  });
  it("enabled, matching tag, active and healthy: exit 0 without a notice", () => {
    const r = run([SHA], status(SHA) + portal("enabled", "active", SHA, "healthy"));
    expect(r.code).toBe(0);
    expect(r.out).toBe(`prod-verify: ok ${SHA}\n`);
    expect(r.err).not.toContain("not enabled");
  });
  it("enabled with another tag: exit 1 naming all four values", () => {
    const r = run([SHA], status(SHA) + portal("enabled", "active", OTHER, "healthy"));
    expect(r.code).toBe(1);
    expect(r.err).toContain(
      `prod-verify: portal=enabled portal_active=active portal_tag=${OTHER} portal_health=healthy (wanted ${SHA}, active, healthy)`,
    );
  });
  it.each(["unhealthy", "starting", "none"])("enabled with portal_health=%s: exit 1", (h) => {
    expect(run([SHA], status(SHA) + portal("enabled", "active", SHA, h)).code).toBe(1);
  });
  it.each(["inactive", "failed", "activating"])("enabled with portal_active=%s: exit 1", (a) => {
    expect(run([SHA], status(SHA) + portal("enabled", a, SHA, "healthy")).code).toBe(1);
  });
  it("a bad engine tag still fails first, whatever the portal says", () => {
    expect(run([SHA], status(OTHER) + portal("enabled", "active", SHA, "healthy")).code).toBe(1);
  });
});

describe("prod-verify.sh", () => {
  it("exits 0 when app_tag matches and the image is present", () => {
    expect(run([SHA], status(SHA)).code).toBe(0);
  });
  it("exits 1 on a tag mismatch and reports both values on stderr", () => {
    const r = run([SHA], status(OTHER));
    expect(r.code).toBe(1);
    expect(r.err).toContain(`prod-verify: app_tag=${OTHER} image_present=yes`);
  });
  it("exits 1 when the image is absent", () => {
    const r = run([SHA], status(SHA, "no"));
    expect(r.code).toBe(1);
    expect(r.err).toContain("image_present=no");
  });
  it("exits 1 on a remote failure (rc 1)", () => {
    expect(run([SHA], status(SHA), 1).code).toBe(1);
  });
  it("exits 4 when ssh itself fails (255)", () => {
    expect(run([SHA], "", 255).code).toBe(4);
  });
  it("exits 2 without an argument", () => {
    expect(run([]).code).toBe(2);
  });
  it.each([SHA.slice(0, 39), SHA.toUpperCase(), "main"])("exits 2 for the argument %s", (arg) => {
    expect(run([arg], status(SHA)).code).toBe(2);
  });
  it("exits 2 for an extra argument", () => {
    expect(run([SHA, SHA], status(SHA)).code).toBe(2);
  });
});
