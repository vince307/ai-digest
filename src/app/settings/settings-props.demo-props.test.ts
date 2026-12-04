import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeSettingsDbs } from "@/core/db/settings";
import { clearReadOnlyHandles } from "@/core/db/read-only";
import { closeNewsletterDbs } from "@/core/db/newsletter";
import { closeUsageDbs, recordCall } from "@/core/db/usage";
import { resetPortalLog } from "@/core/portal/log";
import { savePromptVersion, setRecipients } from "@/core/settings/operations";
import { settingsProps } from "./settings-props";

// The serialised props of the demo view hold none of the private values (FR-031). The marker values below are seeded
// into the real stores; the owner variant must still carry each, so the test proves both sides.
const RECIPIENT = "secret-recipient@firma.test";
const PROMPT = "PROMPT-BODY-MARKER";
const COST = "0.4242";
const NOW = new Date("2026-11-17T11:00:00.000Z");
let root: string;
let env: Record<string, string | undefined>;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "settings-demo-props-"));
  mkdirSync(join(root, "data"));
  writeFileSync(
    join(root, "sources.yaml"),
    'youtube:\n  - handle: "@a"\nfilters:\n  min_duration_sec: 240\n  max_age_days: 14\n',
  );
  env = { AI_DIGEST_ROOT: root };
  resetPortalLog();
  setRecipients(env, RECIPIENT);
  savePromptVersion(env, "summarise", `${PROMPT} v1`, new Date("2026-11-17T10:00:00Z"));
  savePromptVersion(env, "summarise-post", `${PROMPT} post`, new Date("2026-11-17T10:01:00Z"));
  recordCall(
    env,
    {
      source: "chat",
      outcome: "ok",
      measured: "full",
      model: "m",
      input: 700,
      output: 300,
      cacheRead: 0,
      cacheCreation: 0,
      costUsd: Number(COST),
      numTurns: 1,
      durationMs: 1,
      isError: false,
      subtype: "success",
    },
    NOW,
  );
});
afterEach(() => {
  closeSettingsDbs();
  closeUsageDbs();
  closeNewsletterDbs();
  clearReadOnlyHandles();
  rmSync(root, { recursive: true, force: true });
});

describe("settingsProps for a demo visitor", () => {
  it("the owner variant carries each private marker (so the demo test below proves something)", () => {
    const json = JSON.stringify(settingsProps(env, undefined, NOW, "owner"));
    expect(json).toContain(RECIPIENT);
    expect(json).toContain(PROMPT);
    expect(json).toContain(COST);
  });

  it("the serialised demo props contain no recipient, no prompt text and no amount", () => {
    const json = JSON.stringify(settingsProps(env, undefined, NOW, "demo"));
    expect(json).not.toContain(RECIPIENT);
    expect(json).not.toContain("firma.test");
    expect(json).not.toContain(PROMPT);
    expect(json).not.toContain(COST);
    expect(json).not.toMatch(/costUsd|"text"|candidates|versions/);
  });

  it("carries only the fixed example addresses", () => {
    const json = JSON.stringify(settingsProps(env, undefined, NOW, "demo"));
    const addresses = json.match(/[\w.+-]+@[\w.-]+/g) ?? [];
    expect(addresses.length).toBeGreaterThan(0);
    for (const a of addresses) expect(a.endsWith("@przyklad.pl")).toBe(true);
  });

  it("keeps the public figures: filters, model, token counts, versions and the subscriber counts", () => {
    const v = settingsProps(env, undefined, NOW, "demo");
    expect(v.demo).toBe(true);
    expect(v.filters).toMatchObject({ state: "ok", minDurationSec: 240, maxAgeDays: 14 });
    expect(v.pool.today).toEqual({ tokens: 1000, calls: 1, unmeasured: 0 });
    expect(v.prompts[0]).toMatchObject({ kind: "summarise", source: "saved", versionCount: 1 });
    expect(v.subscribers.state).toBe("ok");
  });
});
