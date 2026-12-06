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
      '  *"show "*":src/app/landing/landing-header.tsx") [[ "$STUB_GIT_LANDING" == present ]] && printf \'%s\\n\' \'<Link className="login" href="/login">\' || exit 128 ;;',
      '  *"show "*":src/proxy.ts") [[ "$STUB_GIT_LANDING" == present ]] && printf \'%s\\n\' \'"Cache-Control", "private, no-store"\' || printf \'%s\\n\' \'old proxy\' ;;',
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
      STUB_GIT_LANDING: "present",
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
const landing = (w: string) => `portal_landing=${w}\n`;
const LANDING_OK = landing("ok");
const live = status(SHA) + portal("enabled", "active", SHA, "healthy");

// The five chat keys of `ad-ops status` (OB-149), in the order ad-ops-root prints them.
const chatKeys = (mode: string, reason: string, bin: string, chatDb: string, shareDb: string) =>
  `portal_chat=${mode}\nportal_chat_reason=${reason}\nportal_chat_bin=${bin}\nportal_chat_db=${chatDb}\nportal_share_db=${shareDb}\n`;
// The four M-3 store keys of `ad-ops status` (audit-m3-fixes OB-347), quiet.
const M3_KEYS = ["portal_plan_db", "portal_guests_db", "portal_newsletter_db", "portal_editions_db"] as const;
const m3Keys = (w: string) => M3_KEYS.map((k) => `${k}=${w}\n`).join("");
// The demo store key (OB-436) is its own group after the M-3 four, with its own single missing-key notice.
const demoKey = (w: string) => `portal_demo_db=${w}\n`;
const M3_OK = m3Keys("ok") + demoKey("ok");
// ... followed by the two quiet store keys, so the chat rows read as before the store rule; the store rows use `chatKeys`.
const chat = (mode: string, reason: string, bin: string, chatDb: string, shareDb: string) =>
  `${chatKeys(mode, reason, bin, chatDb, shareDb)}portal_settings_db=ok\nportal_usage_db=ok\n${M3_OK}`;
const QUIET = chat("disabled", "no_token", "found", "ok", "ok");
const MISSING_NOTICE = "prod-verify: portal_chat keys missing (ad-ops-root not reinstalled yet); chat not checked";
const STORES_MISSING_NOTICE = "prod-verify: portal_settings_db and portal_usage_db missing (ad-ops-root not reinstalled yet); stores not checked";
const DEMO_MISSING_NOTICE = "prod-verify: portal_demo_db missing (ad-ops-root not reinstalled yet); demo store not checked";
const M3_MISSING_NOTICE = "prod-verify: portal_plan_db portal_guests_db portal_newsletter_db portal_editions_db missing (ad-ops-root not reinstalled yet); M-3 stores not checked";

describe("prod-verify.sh portal readiness", () => {
  it("portal_ready=yes: exit 0, no notice", () => {
    const r = run([SHA], live + ready("yes", "none") + QUIET + LANDING_OK);
    expect(r.code).toBe(0);
    expect(r.err).not.toContain("portal");
    expect(r.err).not.toContain("chat");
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
  it.each(["db=MIGRATION_GAP", "db=DB_TOO_NEW", "db=DB_TOO_OLD", "db=other", "weird", "SMTP_PASS,db=MIGRATION_GAP", "db=MIGRATION_GAP,SMTP_PASS"])(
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

describe("prod-verify.sh chat rule (OB-149 exit table)", () => {
  const body = (c: string, ready_ = ready("yes", "none")) => live + ready_ + c + LANDING_OK;
  const NOTICE = /^prod-verify: portal_chat\S* /m;

  it.each([
    ["enabled none found ok ok", chat("enabled", "none", "found", "ok", "ok")],
    ["the quiet production state, stores ok", chat("disabled", "no_token", "found", "ok", "ok")],
    ["the quiet production state, stores absent", chat("disabled", "no_token", "found", "absent", "absent")],
    ["stores DB_TOO_OLD", chat("enabled", "none", "found", "DB_TOO_OLD", "DB_TOO_OLD")],
  ])("quiet: %s exits 0 with no notice", (_n, c) => {
    const r = run([SHA], body(c));
    expect(r.code).toBe(0);
    expect(r.err).toBe("");
    expect(r.out).toBe(`prod-verify: ok ${SHA}\n`);
  });

  it("a status without the keys (old ad-ops-root): exit 0 with exactly the missing-keys notice", () => {
    const r = run([SHA], body(""));
    expect(r.code).toBe(0);
    expect(r.err).toBe(`${MISSING_NOTICE}\n${STORES_MISSING_NOTICE}\n${M3_MISSING_NOTICE}\n${DEMO_MISSING_NOTICE}\n`);
  });
  it("one key missing is the same notice and no other key is read (a bad word elsewhere stays quiet)", () => {
    const r = run([SHA], body("portal_chat=fake\nportal_chat_reason=api_key\nportal_chat_bin=missing\nportal_chat_db=ok\n"));
    expect(r.code).toBe(0);
    expect(r.err).toBe(`${MISSING_NOTICE}\n${STORES_MISSING_NOTICE}\n${M3_MISSING_NOTICE}\n${DEMO_MISSING_NOTICE}\n`);
    expect(r.out).not.toContain("EXTERNAL");
  });
  it.each([
    ["portal_chat", chat("unknown", "none", "found", "ok", "ok")],
    ["portal_chat_reason", chat("enabled", "unknown", "found", "ok", "ok")],
    ["portal_chat_bin", chat("enabled", "none", "unknown", "ok", "ok")],
    ["portal_chat_db", chat("enabled", "none", "found", "unknown", "ok")],
    ["portal_share_db", chat("enabled", "none", "found", "ok", "unknown")],
  ])("%s=unknown (old image): a notice, exit 0", (key, c) => {
    const r = run([SHA], body(c));
    expect(r.code).toBe(0);
    expect(r.err).toContain(`prod-verify: ${key}=unknown`);
  });

  it.each([
    ["bin=missing", chat("disabled", "no_token", "missing", "ok", "ok")],
    ["reason=no_binary", chat("disabled", "no_binary", "found", "ok", "ok")],
    ["chat_db SQLITE_ERROR", chat("enabled", "none", "found", "SQLITE_ERROR", "ok")],
    ["share_db MIGRATION_FAILED", chat("enabled", "none", "found", "ok", "MIGRATION_FAILED")],
    ["chat_db ERR_DLOPEN_FAILED", chat("enabled", "none", "found", "ERR_DLOPEN_FAILED", "ok")],
    ["share_db other", chat("enabled", "none", "found", "ok", "other")],
  ])("image fault %s: exit 1, no EXTERNAL line", (_n, c) => {
    const r = run([SHA], body(c));
    expect(r.code).toBe(1);
    expect(r.out).not.toContain("EXTERNAL");
    expect(r.err).toContain("the image can cause or fix this");
  });

  it.each([
    ["reason=api_key", chat("disabled", "api_key", "found", "ok", "ok"), "portal_chat_reason=api_key"],
    ["chat=fake", chat("fake", "none", "found", "ok", "ok"), "portal_chat=fake"],
    ["chat_db not_configured", chat("enabled", "none", "found", "not_configured", "ok"), "portal_chat_db=not_configured"],
    ["chat_db busy", chat("enabled", "none", "found", "busy", "ok"), "portal_chat_db=busy"],
    ["chat_db SQLITE_CANTOPEN_ISDIR", chat("enabled", "none", "found", "SQLITE_CANTOPEN_ISDIR", "ok"), "portal_chat_db=SQLITE_CANTOPEN_ISDIR"],
    ["share_db SQLITE_FULL", chat("enabled", "none", "found", "ok", "SQLITE_FULL"), "portal_share_db=SQLITE_FULL"],
    ["share_db SQLITE_PERM", chat("enabled", "none", "found", "ok", "SQLITE_PERM"), "portal_share_db=SQLITE_PERM"],
    ["share_db EROFS", chat("enabled", "none", "found", "ok", "EROFS"), "portal_share_db=EROFS"],
    ["chat_db ENOSPC", chat("enabled", "none", "found", "ENOSPC", "ok"), "portal_chat_db=ENOSPC"],
  ])("external %s: exit 3 with an EXTERNAL line, no rollback", (_n, c, word) => {
    const r = run([SHA], body(c));
    expect(r.code).toBe(3);
    expect(r.out).toBe(`EXTERNAL: ${word}\n`);
    expect(r.err).toContain("no rollback");
  });

  it.each([
    ["reason=error", chat("disabled", "error", "found", "ok", "ok"), "portal_chat_reason=error"],
    ["chat_db DB_TOO_NEW", chat("enabled", "none", "found", "DB_TOO_NEW", "ok"), "portal_chat_db=DB_TOO_NEW"],
    ["share_db DB_TOO_NEW", chat("enabled", "none", "found", "ok", "DB_TOO_NEW"), "portal_share_db=DB_TOO_NEW"],
    ["chat=other", chat("other", "none", "found", "ok", "ok"), "portal_chat=other"],
    ["reason=other", chat("disabled", "other", "found", "ok", "ok"), "portal_chat_reason=other"],
    ["bin=other", chat("enabled", "none", "other", "ok", "ok"), "portal_chat_bin=other"],
  ])("notice only %s: exit 0", (_n, c, word) => {
    const r = run([SHA], body(c));
    expect(r.code).toBe(0);
    expect(r.err).toContain(`prod-verify: ${word}`);
    expect(r.out).toBe(`prod-verify: ok ${SHA}\n`);
  });

  it("a dark chat (no_token) never exits 1, whatever the stores say that is quiet", () => {
    for (const db of ["ok", "absent", "DB_TOO_OLD"]) {
      expect(run([SHA], body(chat("disabled", "no_token", "found", db, db))).code).toBe(0);
    }
  });

  it("image fault and external in the chat keys together: exit 1 (image over external)", () => {
    const r = run([SHA], body(chat("disabled", "api_key", "missing", "ok", "ok")));
    expect(r.code).toBe(1);
    expect(r.out).not.toContain("EXTERNAL");
  });
  it("readiness image token + chat external: exit 1", () => {
    const r = run([SHA], body(chat("disabled", "api_key", "found", "ok", "ok"), ready("no", "db=SQLITE_ERROR")));
    expect(r.code).toBe(1);
    expect(r.out).not.toContain("EXTERNAL");
  });
  it("readiness external + chat image fault: exit 1", () => {
    const r = run([SHA], body(chat("disabled", "no_token", "missing", "ok", "ok"), ready("no", "SMTP_PASS")));
    expect(r.code).toBe(1);
  });
  it("readiness external only + quiet chat: exit 3 as before", () => {
    const r = run([SHA], body(QUIET, ready("no", "SMTP_PASS")));
    expect(r.code).toBe(3);
    expect(r.out).toBe("EXTERNAL: portal_ready=no portal_problems=SMTP_PASS\n");
  });
  it("readiness external + chat external: exit 3, one EXTERNAL line naming both", () => {
    const r = run([SHA], body(chat("disabled", "api_key", "found", "ok", "ok"), ready("no", "SMTP_PASS")));
    expect(r.code).toBe(3);
    expect(r.out).toBe("EXTERNAL: portal_ready=no portal_problems=SMTP_PASS portal_chat_reason=api_key\n");
  });
  it("readiness image fault with the chat keys missing: exit 1 (the chat rule never masks readiness)", () => {
    expect(run([SHA], body("", ready("no", "db=SQLITE_ERROR"))).code).toBe(1);
  });

  it.each(["unknown", "unsupported"])("portal_ready=%s asks no chat key: a bad chat state changes nothing", (v) => {
    const r = run([SHA], body(chat("fake", "no_binary", "missing", "SQLITE_ERROR", "SQLITE_ERROR"), ready(v, v)), 0, { STUB_GIT_ROUTE: "absent" });
    expect(r.code).toBe(0);
    expect(r.err).not.toMatch(NOTICE);
  });
  it("a missing portal_ready line asks no chat key", () => {
    const r = run([SHA], live + chat("fake", "no_binary", "missing", "SQLITE_ERROR", "SQLITE_ERROR"));
    expect(r.code).toBe(0);
    expect(r.err).not.toMatch(NOTICE);
  });
  it("portal not enabled asks no chat key", () => {
    const r = run([SHA], status(SHA) + portal("disabled", "inactive", "none", "none") + chat("fake", "no_binary", "missing", "SQLITE_ERROR", "ok"));
    expect(r.code).toBe(0);
    expect(r.err).not.toMatch(NOTICE);
  });
});

describe("prod-verify.sh landing rule (OB-215)", () => {
  const body = (l = LANDING_OK) => live + ready("yes", "none") + QUIET + l;
  const NOTICE_RE = /prod-verify: portal_landing/;

  it("ok: exit 0 and quiet", () => {
    const r = run([SHA], body());
    expect(r.code).toBe(0);
    expect(r.err).not.toMatch(NOTICE_RE);
  });
  it("a missing line (old ad-ops-root, the window before the reinstall): notice, exit 0, never a rollback", () => {
    const r = run([SHA], body(""));
    expect(r.code).toBe(0);
    expect(r.err).toContain("prod-verify: portal_landing missing (ad-ops-root not reinstalled yet); landing not checked");
  });
  it("unknown: notice, exit 0", () => {
    const r = run([SHA], body(landing("unknown")));
    expect(r.code).toBe(0);
    expect(r.err).toMatch(NOTICE_RE);
  });
  it.each(["status_502", "status_307", "no_marker", "shared_cache"])("%s with a <want> that ships the landing: exit 1", (w) => {
    const r = run([SHA], body(landing(w)));
    expect(r.code).toBe(1);
    expect(r.err).toContain(`prod-verify: portal_landing=${w} (the image serves /)`);
  });
  it.each(["status_307", "no_marker", "shared_cache"])("%s with a <want> that predates the landing: notice, exit 0", (w) => {
    const r = run([SHA], body(landing(w)), 0, { STUB_GIT_LANDING: "absent" });
    expect(r.code).toBe(0);
    expect(r.err).toContain(`prod-verify: portal_landing=${w} (${SHA} predates the landing check)`);
  });
  it("predates (the image has no prerendered landing) with a <want> that ships the landing: notice, exit unchanged, never a rollback", () => {
    const r = run([SHA], body(landing("predates")));
    expect(r.code).toBe(0);
    expect(r.err).toContain("prod-verify: portal_landing=predates (the image predates the landing; not checked)");
  });
  it("<want> unknown to the local repo: exit 5", () => {
    const r = run([SHA], body(landing("no_marker")), 0, { STUB_GIT_COMMIT: "missing" });
    expect(r.code).toBe(5);
  });
  it("git is not asked when the word is ok, missing or unknown", () => {
    rmSync(gitLog, { force: true });
    run([SHA], body());
    run([SHA], body(""));
    run([SHA], body(landing("unknown")));
    expect(existsSync(gitLog)).toBe(false);
  });
  it("portal=not-enabled: the landing is not read", () => {
    const r = run([SHA], status(SHA) + portal("disabled", "inactive", "none", "none") + landing("status_502"));
    expect(r.code).toBe(0);
    expect(r.err).not.toMatch(NOTICE_RE);
  });
  it("a failing word never hides an external readiness fault (exit 3 stays) but the image's exit 1 wins", () => {
    const ext = run([SHA], live + ready("no", "SMTP_PASS") + QUIET + landing("ok"));
    expect(ext.code).toBe(3);
    const both = run([SHA], live + ready("yes", "none") + QUIET + landing("status_502"));
    expect(both.code).toBe(1);
  });
});

describe("prod-verify.sh store keys (portal_settings_db, portal_usage_db)", () => {
  const stores = (settingsDb: string, usageDb: string) => `portal_settings_db=${settingsDb}\nportal_usage_db=${usageDb}\n${M3_OK}`;
  const body = (s: string, c = chatKeys("disabled", "no_token", "found", "ok", "ok")) => live + ready("yes", "none") + c + s + LANDING_OK;

  it.each([
    ["ok ok", stores("ok", "ok")],
    ["absent absent", stores("absent", "absent")],
    ["DB_TOO_OLD both", stores("DB_TOO_OLD", "DB_TOO_OLD")],
  ])("quiet: %s exits 0 with no notice", (_n, s) => {
    const r = run([SHA], body(s));
    expect(r.code).toBe(0);
    expect(r.err).toBe("");
    expect(r.out).toBe(`prod-verify: ok ${SHA}\n`);
  });

  it("portal_usage_db=write_fault is external: exit 3 with an EXTERNAL line, no rollback", () => {
    const r = run([SHA], body(stores("ok", "write_fault")));
    expect(r.code).toBe(3);
    expect(r.out).toBe("EXTERNAL: portal_usage_db=write_fault\n");
    expect(r.err).toContain("no rollback");
  });

  it("portal_settings_db=DB_TOO_NEW is a notice: exit 0", () => {
    const r = run([SHA], body(stores("DB_TOO_NEW", "ok")));
    expect(r.code).toBe(0);
    expect(r.err).toContain("prod-verify: portal_settings_db=DB_TOO_NEW");
    expect(r.out).toBe(`prod-verify: ok ${SHA}\n`);
  });

  it.each([
    ["portal_settings_db=weird", stores("weird", "ok")],
    ["portal_usage_db=weird", stores("ok", "weird")],
    ["portal_settings_db=MIGRATION_FAILED", stores("MIGRATION_FAILED", "ok")],
    ["portal_usage_db=other", stores("ok", "other")],
  ])("an unlisted word %s is the image's: exit 1, no EXTERNAL line", (_n, s) => {
    const r = run([SHA], body(s));
    expect(r.code).toBe(1);
    expect(r.out).not.toContain("EXTERNAL");
    expect(r.err).toContain("the image can cause or fix this");
  });

  it.each([
    ["portal_settings_db=SQLITE_CORRUPT", stores("SQLITE_CORRUPT", "ok")],
    ["portal_usage_db=EROFS", stores("ok", "EROFS")],
  ])("a file-system word %s is external: exit 3", (_n, s) => {
    expect(run([SHA], body(s)).code).toBe(3);
  });

  it("write_fault on a chat key is not special: only portal_usage_db has it (image fault elsewhere)", () => {
    expect(run([SHA], body(stores("ok", "ok"), chatKeys("enabled", "none", "found", "write_fault", "ok"))).code).toBe(1);
  });

  it("both keys missing (old ad-ops-root): a notice, exit 0, and the five chat keys are still checked", () => {
    const r = run([SHA], body("", chatKeys("disabled", "no_token", "missing", "ok", "ok")));
    expect(r.code).toBe(1);
    expect(r.err).toContain("portal_chat_bin=missing (the image can cause or fix this)");
    const q = run([SHA], body(""));
    expect(q.code).toBe(0);
    expect(q.err).toContain("portal_settings_db and portal_usage_db missing (ad-ops-root not reinstalled yet); stores not checked");
    expect(q.err).not.toContain("portal_chat keys missing");
  });

  it("unknown (an older image): a notice, exit 0", () => {
    const r = run([SHA], body(stores("unknown", "unknown")));
    expect(r.code).toBe(0);
    expect(r.err).toContain("prod-verify: portal_settings_db=unknown");
  });

  it("an external store word and an image chat fault together: exit 1", () => {
    expect(run([SHA], body(stores("ok", "write_fault"), chatKeys("disabled", "no_token", "missing", "ok", "ok"))).code).toBe(1);
  });

  it.each(["unknown", "unsupported"])("portal_ready=%s asks no store key", (v) => {
    const r = run([SHA], live + ready(v, v) + stores("weird", "write_fault") + LANDING_OK, 0, { STUB_GIT_ROUTE: "absent" });
    expect(r.code).toBe(0);
    expect(r.out).not.toContain("EXTERNAL");
  });
});

describe("prod-verify.sh M-3 store keys (plan, guests, newsletter, editions)", () => {
  const base = (s: string) => live + ready("yes", "none") + chatKeys("disabled", "no_token", "found", "ok", "ok") + "portal_settings_db=ok\nportal_usage_db=ok\n" + s + demoKey("ok") + LANDING_OK;
  const one = (k: (typeof M3_KEYS)[number], w: string) => M3_KEYS.map((x) => `${x}=${x === k ? w : "ok"}\n`).join("");

  it.each(["ok", "absent", "DB_TOO_OLD"])("quiet: all four %s exits 0 with no notice", (w) => {
    const r = run([SHA], base(m3Keys(w)));
    expect(r.code).toBe(0);
    expect(r.err).toBe("");
  });

  it("all four missing (old ad-ops-root): one notice, exit 0", () => {
    const r = run([SHA], base(""));
    expect(r.code).toBe(0);
    expect(r.err.match(/portal_plan_db portal_guests_db portal_newsletter_db portal_editions_db missing/g)).toHaveLength(1);
  });

  it("unknown (an older image): a notice, exit 0", () => {
    const r = run([SHA], base(m3Keys("unknown")));
    expect(r.code).toBe(0);
    expect(r.err).toContain("prod-verify: portal_guests_db=unknown");
  });

  it("DB_TOO_NEW is a notice: exit 0", () => {
    const r = run([SHA], base(one("portal_newsletter_db", "DB_TOO_NEW")));
    expect(r.code).toBe(0);
    expect(r.err).toContain("prod-verify: portal_newsletter_db=DB_TOO_NEW");
  });

  it.each(M3_KEYS)("%s: a file-system word is external (exit 3), an unlisted word is the image's (exit 1)", (k) => {
    expect(run([SHA], base(one(k, "SQLITE_CORRUPT"))).code).toBe(3);
    const r = run([SHA], base(one(k, "weird")));
    expect(r.code).toBe(1);
    expect(r.err).toContain(`prod-verify: ${k}=weird (the image can cause or fix this)`);
  });

  it("write_fault is only the usage store's word: on a M-3 key it is the image's", () => {
    expect(run([SHA], base(one("portal_plan_db", "write_fault"))).code).toBe(1);
  });
});

describe("prod-verify.sh demo store key (OB-436)", () => {
  const base = (s: string) => live + ready("yes", "none") + chatKeys("disabled", "no_token", "found", "ok", "ok") + "portal_settings_db=ok\nportal_usage_db=ok\n" + m3Keys("ok") + s + LANDING_OK;

  it.each(["ok", "absent", "DB_TOO_OLD"])("%s is quiet: exit 0, no notice", (w) => {
    const r = run([SHA], base(demoKey(w)));
    expect(r.code).toBe(0);
    expect(r.err).toBe("");
  });

  it("missing (old ad-ops-root): exactly its own notice, exit unchanged, the M-3 notice absent", () => {
    const r = run([SHA], base(""));
    expect(r.code).toBe(0);
    expect(r.err).toBe(`${DEMO_MISSING_NOTICE}\n`);
  });

  it("DB_TOO_NEW is a notice: exit 0", () => {
    const r = run([SHA], base(demoKey("DB_TOO_NEW")));
    expect(r.code).toBe(0);
    expect(r.err).toContain("prod-verify: portal_demo_db=DB_TOO_NEW");
  });

  it("a fault word is the image's (exit 1)", () => {
    const r = run([SHA], base(demoKey("weird")));
    expect(r.code).toBe(1);
    expect(r.err).toContain("prod-verify: portal_demo_db=weird (the image can cause or fix this)");
  });

  it("a file-system word is external (exit 3) with an EXTERNAL line", () => {
    const r = run([SHA], base(demoKey("SQLITE_CORRUPT")));
    expect(r.code).toBe(3);
    expect(r.out).toContain("EXTERNAL: portal_demo_db=SQLITE_CORRUPT");
  });
});
