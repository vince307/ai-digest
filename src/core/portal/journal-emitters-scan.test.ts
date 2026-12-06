import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PORTAL_ERROR_EREs } from "../../../deploy/engine-line-fixtures";

// A failure word the portal prints must be counted by the daily `faults=` ERE or be listed here as a state word with
// a reason (OB-346). The scan reads the real sources, so a new emitter that is neither fails this suite.

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const FAULT = new RegExp(PORTAL_ERROR_EREs.fault);
const FAILURE_WORD = /=failed|result=failed|_db=error|_db=unavailable|send failed|=uncertain/;
const CALL = /\b(?:portalLog|logEvent|doorLog|line)\(\s*(["'`])([^"'`$]*)\1(?:\s*,\s*\{\s*detail:\s*(["'])([^"'$]*)\3)?/g;

/** Literal heads that are states, not faults: the line as printed, and why it stays out of `fault`. */
const STATE_WORDS: Record<string, string> = {
  "portal: newsletter_signup=rejected": "the relay refused the visitor's recipient (plan-review F4), not a fault",
  "portal: test_mail=uncertain": "a lost reply: the owner checks the inbox, the line already says so",
  "portal: share_send=uncertain": "a lost reply: the share row carries the uncertain state",
  "portal: login_link result=failed": "always follows a counted `login_link send failed` or `db error` line",
  "portal: demo_request=rejected": "the relay refused the visitor's recipient, not a fault (as the sign-up)",
  "portal: newsletter_sends_db=error": "only the engine CLI `newsletter check|send` reaches it, never the portal journal; it shows as `newsletter_check=unavailable` on the check line and `stopped=store` on the list run",
  "portal: plan_db=unavailable": "shown by the plan tile and the check line, not a fault count",
  "portal: plan_db=busy": "the engine is writing; the plan tile says „Silnik pracuje”, informational",
  "portal: demo_db=busy": "the engine is writing; the demo tile says „Silnik pracuje”, informational",
  "portal: plan_db=unparsed": "an event with no usable window (informational, counted by the nightly plan_unparsed=)",
};

/** Words built from a template: the source file that builds them, its text, the failure line, and whether `fault` counts it. */
const TEMPLATES: { file: string; needle: string; line: string; counted: boolean; why?: string }[] = [
  { file: "core/newsletter/door.ts", needle: "newsletter_${kind}=${word}", line: "portal: newsletter_confirm=failed", counted: true },
  { file: "core/newsletter/door.ts", needle: "newsletter_${kind}=${word}", line: "portal: newsletter_unsubscribe=failed reason=no_root via=one_click", counted: true },
  { file: "core/newsletter/door.ts", needle: "newsletter_signup=${word}", line: "portal: newsletter_signup=failed reason=store", counted: true },
  { file: "core/tester/door.ts", needle: "tester_request=${word}", line: "portal: tester_request=failed smtp=550 stage=rcpt", counted: true },
  { file: "core/tester/door.ts", needle: "tester_request=${word}", line: "portal: tester_request=uncertain stage=conn", counted: true },
  { file: "core/demo/door.ts", needle: "demo_request=${word}", line: "portal: demo_request=failed stage=conn", counted: true },
  { file: "core/db/newsletter-sends.ts", needle: "newsletter_sends_db=error", line: "portal: newsletter_sends_db=error", counted: false, why: STATE_WORDS["portal: newsletter_sends_db=error"] },
  { file: "app/dashboard/demo-tile.tsx", needle: "demo_db=${counts.state}", line: "portal: demo_db=unavailable", counted: true },
  { file: "app/dashboard/demo-tile.tsx", needle: "demo_db=${counts.state}", line: "portal: demo_db=busy", counted: false, why: STATE_WORDS["portal: demo_db=busy"] },
  { file: "app/guests/guests-props.ts", needle: "demo_db=${view.state}", line: "portal: demo_db=unavailable", counted: true },
  { file: "app/guests/guests-props.ts", needle: "demo_db=${view.state}", line: "portal: demo_db=busy", counted: false, why: STATE_WORDS["portal: demo_db=busy"] },
  { file: "core/demo/door.ts", needle: "demo_request=${word}", line: "portal: demo_request=rejected smtp=550", counted: false, why: STATE_WORDS["portal: demo_request=rejected"] },
  { file: "core/demo/sample.ts", needle: "demo_sample=${word}", line: "portal: demo_sample=failed smtp=550 stage=rcpt", counted: true },
  { file: "core/demo/sample.ts", needle: "demo_sample=${word}", line: "portal: demo_sample=uncertain stage=conn", counted: true },
  { file: "app/guests/actions.ts", needle: '"demo_admin=remove"', line: "portal: demo_admin=remove result=failed", counted: true },
  { file: "app/settings/settings-props.ts", needle: "newsletter_db=${c.state}", line: "portal: newsletter_db=unavailable", counted: true },
  { file: "app/settings/actions.ts", needle: "newsletter_admin=remove", line: "portal: newsletter_admin=remove result=failed", counted: true },
  { file: "app/guests/actions.ts", needle: "guest_admin=${op}", line: "portal: guest_admin=invite result=failed smtp=421", counted: true },
  { file: "app/sources/actions.ts", needle: '"source_add"', line: "portal: source_add result=failed kind=blog", counted: true },
  { file: "app/sources/actions.ts", needle: '"source_remove"', line: "portal: source_remove result=failed kind=channel", counted: true },
  { file: "core/portal/login.ts", needle: '"login_link send failed"', line: "portal: login_link send failed code=EENVELOPE response=550 command=RCPT", counted: true },
  { file: "core/share/operations.ts", needle: "share_send=${outcome}", line: "portal: share_send=failed recipients=1", counted: true },
  { file: "core/share/operations.ts", needle: "share_send=${outcome}", line: "portal: share_send=uncertain recipients=1", counted: false, why: STATE_WORDS["portal: share_send=uncertain"] },
];

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return walk(p);
    return /\.(?:ts|tsx)$/.test(d.name) && !/\.(?:test|spec)\.|\.d\.ts$/.test(d.name) ? [p] : [];
  });
}

function literalLines(): { file: string; line: string }[] {
  const out: { file: string; line: string }[] = [];
  for (const file of walk(SRC)) {
    const text = readFileSync(file, "utf8");
    for (const m of text.matchAll(CALL)) {
      const head = m[2] ?? "";
      if (!FAILURE_WORD.test(head)) continue;
      out.push({ file: relative(SRC, file), line: `portal: ${head}${m[4] ? ` ${m[4]}` : ""}` });
    }
  }
  return out;
}

describe("failure words the portal prints (journal emitters scan, OB-346)", () => {
  const found = literalLines();

  it("reads the sources: the known failure heads are found", () => {
    const lines = found.map((f) => f.line);
    expect(lines).toContain("portal: chat_db=error");
    expect(lines).toContain("portal: login_link send failed");
    expect(lines).toContain("portal: settings_preview=failed reason=error");
  });

  it("every literal failure word is counted by `fault` or is a listed state word", () => {
    const uncounted = found.filter((f) => !FAULT.test(f.line) && !(f.line in STATE_WORDS));
    expect(uncounted.map((f) => `${f.file}: ${f.line}`)).toEqual([]);
  });

  it("every template-built failure word is counted by `fault`, or a state word with a reason", () => {
    for (const t of TEMPLATES) {
      expect(readFileSync(join(SRC, t.file), "utf8"), `${t.file} builds ${t.needle}`).toContain(t.needle);
      expect(FAULT.test(t.line), t.line).toBe(t.counted);
      if (!t.counted) expect(t.why, t.line).toBeTruthy();
    }
  });

  it("a state word is never also counted by `fault`, and each has a reason", () => {
    for (const [line, why] of Object.entries(STATE_WORDS)) {
      expect(why.length, line).toBeGreaterThan(5);
      expect(FAULT.test(line), line).toBe(false);
    }
  });
});
