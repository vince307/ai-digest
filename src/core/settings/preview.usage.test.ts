import { rmSync } from "node:fs";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeChatDbs } from "../db/chat";
import { clearReadOnlyHandles } from "../db/read-only";
import { closePlanDbs, planDbPath } from "../db/plan";
import { closeSettingsDbs } from "../db/settings";
import { closeUsageDbs, usageDbPath } from "../db/usage";
import { resetPortalLog } from "../portal/log";
import { IDS, openSeeded, sum, type Seeded } from "../status/items.fixture";
import type { PreviewAgent } from "./preview-agent";
import { runSettingsPreview } from "./preview";

let s: Seeded & { cleanup: () => void };
let env: Record<string, string | undefined>;
const NOON = new Date("2026-11-17T11:00:00.000Z");
const lines: string[] = [];
const FULL = { measured: "full" as const, model: null, input: 40, output: 10, cacheRead: 0, cacheCreation: 0, costUsd: 0.01, numTurns: 1, durationMs: 5, isError: false, subtype: "success", outcome: "ok" as const };
const agent: PreviewAgent = async (i) => {
  i.onUsage?.({ ...FULL });
  return { kind: "complete", summary: sum("skim", { tldr: "K" }), model: "claude-opus-5-5" };
};
const req = { kind: "summarise" as const, itemId: IDS.ready, text: "PROMPT", model: "claude-opus-5-5" };
const base = { now: () => NOON, claudeExecutable: "/x/claude", log: { logError: (l: string) => lines.push(l) }, agent };

beforeEach(() => {
  s = openSeeded();
  s.db.close();
  clearReadOnlyHandles();
  env = { AI_DIGEST_ROOT: s.root, CLAUDE_CODE_OAUTH_TOKEN: "tok" };
  lines.length = 0;
  resetPortalLog();
});
afterEach(() => {
  closeChatDbs();
  closeSettingsDbs();
  closeUsageDbs();
  closePlanDbs();
  clearReadOnlyHandles();
  rmSync(s.root, { recursive: true, force: true });
});

describe("preview records its call", () => {
  it("binds the preview id and item id and adds tokens= to the journal", async () => {
    const r = await runSettingsPreview(env, req, () => {}, base);
    expect(r).toMatchObject({ state: "finished", status: "done" });
    const db = new Database(usageDbPath(env)!, { readonly: true });
    const rows = db.prepare("SELECT * FROM calls").all() as Record<string, unknown>[];
    db.close();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source: "preview", preview_id: (r as { previewId: number }).previewId, item_id: IDS.ready, model: "claude-opus-5-5", input_tokens: 40 });
    expect(lines).toEqual(["portal: settings_preview=done reason=none cause=none tokens=50"]);
  });

  it("an unwritable usage.db leaves the preview outcome unchanged", async () => {
    const clean = await runSettingsPreview(env, req, () => {}, base);
    lines.length = 0;
    // A recorder that throws (the pool guard now refuses a newer usage.db before the call, so the fault is injected).
    const faulty = await runSettingsPreview(env, req, () => {}, { ...base, recordUsage: () => { throw new Error("disk full"); } });
    expect({ ...faulty, previewId: 0 }).toEqual({ ...clean, previewId: 0 });
    expect(lines.filter((l) => l.startsWith("portal: usage_db=error"))).toHaveLength(1);
    expect(lines.find((l) => l.startsWith("portal: settings_preview="))).toBe("portal: settings_preview=done reason=none cause=none tokens=50");
  });
});

describe("preview records the plan windows", () => {
  it("stores them under source preview", async () => {
    const planning: PreviewAgent = async (i) => {
      i.onPlan?.([{ window: "seven_day", utilization: 0.2, resetsAt: new Date("2026-11-20T11:00:00.000Z"), status: "allowed", origin: "unified" }]);
      return { kind: "complete", summary: sum("skim", { tldr: "K" }), model: "claude-opus-5-5" };
    };
    await runSettingsPreview(env, req, () => {}, { ...base, agent: planning });
    const db = new Database(planDbPath(env)!, { readonly: true });
    const rows = db.prepare("SELECT source, window FROM readings").all();
    db.close();
    expect(rows).toEqual([{ source: "preview", window: "seven_day" }]);
  });
});
