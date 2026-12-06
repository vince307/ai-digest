import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// The enumerating seam (audit root cause 3, OB-436): every `<name>_db` line the readiness route prints must reach each
// surface that reads it, so a store added to `readiness.ts` and missing from the check line, the alarm, the status or
// `prod-verify.sh` fails here, not in production.
const REPO = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p: string) => readFileSync(join(REPO, p), "utf8");

const readiness = read("src/core/portal/readiness.ts");
const wrapper = read("deploy/systemd/ai-digest-run.sh");
const adOpsRoot = read("deploy/ops/ad-ops-root");
const prodVerify = read("scripts/prod-verify.sh");

const NAMES = [...readiness.matchAll(/line\("([a-z]+_db)"/g)].map((m) => m[1]!);

/** A surface a name legitimately misses, with the reason. */
const EXCEPTIONS: Record<string, { surface: string; why: string }[]> = {};

// The one case pattern that lists every informational store line (the first name leads it).
const armOf = (text: string) => text.split("\n").find((l) => l.includes("chat_db=* |")) ?? "";

const skip = (name: string, surface: string) => (EXCEPTIONS[name] ?? []).some((e) => e.surface === surface);

describe("readiness store names reach every surface", () => {
  it("reads the nine store names from readiness.ts", () => {
    expect(NAMES).toEqual(["chat_db", "share_db", "usage_db", "settings_db", "plan_db", "guests_db", "newsletter_db", "editions_db", "demo_db"]);
  });

  it.each(NAMES)("%s: the exceptions carry a reason", (name) => {
    for (const e of EXCEPTIONS[name] ?? []) expect(e.why.length).toBeGreaterThan(5);
  });

  describe.each(NAMES)("%s", (name) => {
    const upper = `PORTAL_${name.toUpperCase()}`;
    const alarm = name.replace(/_/g, "-");

    it("wrapper: the parser arm, the variable, the check echo and the alarm arm", () => {
      if (skip(name, "wrapper")) return;
      expect(armOf(wrapper), "parser arm").toContain(`${name}=*`);
      expect(wrapper, "variable").toContain(upper);
      expect(wrapper, "check echo").toContain(`${name}=$${upper}`);
      expect(wrapper, "alarm arm").toMatch(new RegExp(`check_fail ${alarm}\\b`));
    });

    it("ad-ops-root: the parser arm and the status key", () => {
      if (skip(name, "ad-ops-root")) return;
      expect(armOf(adOpsRoot), "parser arm").toContain(`${name}=*`);
      expect(adOpsRoot, "status key").toContain(`echo "portal_${name}=`);
    });

    it("prod-verify.sh: the status key is in a key array", () => {
      if (skip(name, "prod-verify")) return;
      expect(prodVerify).toMatch(new RegExp(`\\w*keys=\\([^)]*\\bportal_${name}\\b`));
    });
  });
});
