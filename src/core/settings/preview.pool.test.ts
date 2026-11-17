import Database from "better-sqlite3";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeChatDbs } from "../db/chat";
import { clearReadOnlyHandles } from "../db/read-only";
import { closeSettingsDbs } from "../db/settings";
import { closeUsageDbs, recordCall } from "../db/usage";
import { resetPortalLog } from "../portal/log";
import { IDS, openSeeded, sum, type Seeded } from "../status/items.fixture";
import { setPool } from "./operations";
import type { PreviewAgent } from "./preview-agent";
import { runSettingsPreview, type PreviewEvent } from "./preview";

let s: Seeded & { cleanup: () => void };
let env: Record<string, string | undefined>;
const NOON = new Date("2026-11-17T11:00:00.000Z");
const lines: string[] = [];
let calls = 0;
const agent: PreviewAgent = async () => {
  calls += 1;
  return { kind: "complete", summary: sum("skim", { tldr: "K" }), model: "claude-opus-5-5" };
};
const req = { kind: "summarise" as const, itemId: IDS.ready, text: "PROMPT", model: "claude-opus-5-5" };
const base = { now: () => NOON, claudeExecutable: "/x/claude", log: { logError: (l: string) => lines.push(l) }, agent };
const seed = (tokens: number) =>
  recordCall(env, { source: "chat", outcome: "ok", measured: "full", model: "m", input: tokens, output: 0, cacheRead: 0, cacheCreation: 0, costUsd: 0, numTurns: 1, durationMs: 1, isError: false, subtype: "success" }, NOON);

beforeEach(() => {
  s = openSeeded();
  s.db.close();
  clearReadOnlyHandles();
  env = { AI_DIGEST_ROOT: s.root, CLAUDE_CODE_OAUTH_TOKEN: "tok" };
  lines.length = 0;
  calls = 0;
  resetPortalLog();
});
afterEach(() => {
  closeChatDbs();
  closeSettingsDbs();
  closeUsageDbs();
  clearReadOnlyHandles();
  rmSync(s.root, { recursive: true, force: true });
});

describe("the preview and the day pool", () => {
  it("a full day pool is a paused frame with until, no agent call, no previews row", async () => {
    expect(setPool(env, { thread: 10_000, day: 50_000 }, NOON)).toEqual({ result: "ok" });
    seed(50_000);
    const events: PreviewEvent[] = [];
    const r = await runSettingsPreview(env, req, (e) => events.push(e), base);
    expect(r).toMatchObject({ state: "refused", refusal: "pool_day" });
    expect(events).toEqual([{ type: "paused", reason: "pool_day", until: new Date("2026-11-17T23:00:00.000Z") }]);
    expect(calls).toBe(0);
    expect(lines).toEqual(["portal: settings_preview=refused reason=pool_day"]);
    const db = new Database(join(s.root, "data", "settings.db"), { readonly: true });
    expect((db.prepare("SELECT count(*) AS n FROM previews").get() as { n: number }).n).toBe(0);
    db.close();
  });

  it("a newer settings.db refuses unavailable with settings_db=error", async () => {
    closeSettingsDbs();
    const raw = new Database(join(s.root, "data", "settings.db"));
    raw.pragma("user_version = 99");
    raw.close();
    const r = await runSettingsPreview(env, req, () => {}, base);
    expect(r).toMatchObject({ state: "refused", refusal: "unavailable" });
    expect(calls).toBe(0);
    expect(lines.filter((l) => l.startsWith("portal: settings_db=error"))).toHaveLength(1);
  });

  it("a newer usage.db refuses unavailable with usage_db=error", async () => {
    const raw = new Database(join(s.root, "data", "usage.db"));
    raw.pragma("user_version = 99");
    raw.close();
    const r = await runSettingsPreview(env, req, () => {}, base);
    expect(r).toMatchObject({ state: "refused", refusal: "unavailable" });
    expect(calls).toBe(0);
    expect(lines.filter((l) => l.startsWith("portal: usage_db=error"))).toHaveLength(1);
  });
});
