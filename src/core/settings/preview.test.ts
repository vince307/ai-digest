import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appendUserMessage, closeChatDbs, createThread, readPause, setPause, startAssistantMessage } from "../db/chat";
import { clearReadOnlyHandles } from "../db/read-only";
import { closeSettingsDbs, countPreviewsSince, settingsDbPath } from "../db/settings";
import { resetPortalLog } from "../portal/log";
import { CHAT_DAILY_TURNS } from "../chat/guards";
import { activeTurn, stopTurn } from "../chat/active-turn";
import { IDS, openSeeded, sum, TRANSCRIPT_ONLY_WORD, type Seeded } from "../status/items.fixture";
import { MAX_PROMPT_CHARS } from "./operations";
import type { PreviewAgent, PreviewAgentInput, PreviewOutcome } from "./preview-agent";
import { runSettingsPreview, type PreviewEvent, type PreviewRequest } from "./preview";

let s: Seeded & { cleanup: () => void };
let env: Record<string, string | undefined>;
// Tuesday 2026-11-17 12:00 Warsaw: outside every quiet window.
const NOON = new Date("2026-11-17T11:00:00.000Z");
const lines: string[] = [];
const log = { logError: (l: string) => lines.push(l) };
const SECRET_PROMPT = "PROMPT-KANDYDAT-tajny";
const req = (over: Partial<PreviewRequest> = {}): PreviewRequest => ({ kind: "summarise", itemId: IDS.ready, text: SECRET_PROMPT, model: "claude-opus-5-5", ...over });
const base = (over: Record<string, unknown> = {}) => ({ now: () => NOON, claudeExecutable: "/x/claude", log, ...over });
const complete = (over: Partial<Extract<PreviewOutcome, { kind: "complete" }>> = {}): PreviewOutcome => ({
  kind: "complete",
  summary: sum("skim", { tldr: "Kandydat" }),
  model: "claude-opus-5-5",
  ...over,
});
const agentOf = (outcome: PreviewOutcome, inputs: PreviewAgentInput[] = []): PreviewAgent => async (input) => {
  inputs.push(input);
  return outcome;
};
const never: PreviewAgent = async () => {
  throw new Error("the agent must not be called");
};
function collect() {
  const events: PreviewEvent[] = [];
  return { events, emit: (e: PreviewEvent) => events.push(e) };
}
const settingsDb = () => settingsDbPath(env)!;
const summaryRows = () => {
  const db = new Database(s.dbFile, { readonly: true });
  try {
    return db.prepare("SELECT item_id, json, prompt_sha256, created_at FROM summaries ORDER BY item_id").all();
  } finally {
    db.close();
  }
};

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
  clearReadOnlyHandles();
  rmSync(s.root, { recursive: true, force: true });
});

describe("runSettingsPreview", () => {
  it("one complete preview: one call with the candidate prompt and the item's message, a done frame, one budget row, no summary written", async () => {
    const before = summaryRows();
    const inputs: PreviewAgentInput[] = [];
    const c = collect();
    const r = await runSettingsPreview(env, req(), c.emit, base({ agent: agentOf(complete(), inputs) }));
    expect(r).toMatchObject({ state: "finished", status: "done", reason: null });
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({ systemPrompt: SECRET_PROMPT, model: "claude-opus-5-5" });
    expect(inputs[0].message).toContain(TRANSCRIPT_ONLY_WORD);
    expect(inputs[0].message).toContain("Łańcuch dostaw agentów");
    expect(c.events.map((e) => e.type)).toEqual(["meta", "done"]);
    const done = c.events[1] as Extract<PreviewEvent, { type: "done" }>;
    expect(done.summary.tldr).toBe("Kandydat");
    expect(done.model).toBe("claude-opus-5-5");
    expect(done.stored?.tldr).toBe("Krótko o łańcuchu");
    expect(countPreviewsSince(env, new Date(NOON.getTime() - 3600_000))).toBe(1);
    expect(summaryRows()).toEqual(before);
    expect(activeTurn()).toBeNull();
  });

  it("a post gets the post message, and an item with no stored summary compares with null", async () => {
    const inputs: PreviewAgentInput[] = [];
    const c = collect();
    await runSettingsPreview(env, req({ kind: "summarise-post", itemId: IDS.postFull }), c.emit, base({ agent: agentOf(complete(), inputs) }));
    expect(inputs[0].message).toContain("<post>");
    const none = collect();
    await runSettingsPreview(env, req({ itemId: IDS.failed }), none.emit, base({ agent: agentOf(complete()) }));
    expect(none.events.at(-1)).toMatchObject({ type: "done", stored: null });
  });

  it("refuses without calling the agent and without creating settings.db: disabled, run_active, window, paused, budget", async () => {
    const cases: [string, () => Record<string, unknown>, Date][] = [
      ["disabled", () => ({ env: { ...env, CLAUDE_CODE_OAUTH_TOKEN: undefined } }), NOON],
      ["run_active", () => (writeFileSync(join(s.root, "data", "run-active"), `mode=daily started=${Math.floor(NOON.getTime() / 1000) - 60}\n`), {}), NOON],
      ["window", () => (rmSync(join(s.root, "data", "run-active"), { force: true }), {}), new Date("2026-11-17T04:00:00.000Z")],
      ["paused", () => (rmSync(join(s.root, "data", "run-active"), { force: true }), setPause(env, new Date(NOON.getTime() + 3600_000), "limit", NOON), {}), NOON],
      [
        "budget",
        () => {
          rmSync(join(s.root, "data", "run-active"), { force: true });
          rmSync(join(s.root, "data", "chat.db"), { force: true });
          closeChatDbs();
          const t = createThread(env, IDS.ready, "T", NOON);
          for (let i = 0; i < CHAT_DAILY_TURNS; i += 1) startAssistantMessage(env, t, appendUserMessage(env, t, `q${i}`, NOON), "m", NOON);
          return {};
        },
        NOON,
      ],
    ];
    for (const [expected, setup, at] of cases) {
      const extra = setup();
      const e = (extra.env as Record<string, string | undefined> | undefined) ?? env;
      const c = collect();
      const r = await runSettingsPreview(e, req(), c.emit, base({ now: () => at, agent: never }));
      expect(r, expected).toMatchObject({ state: "refused", refusal: expected });
      expect(c.events.at(-1), expected).toMatchObject({ type: expected === "disabled" ? "error" : "paused", reason: expected });
      expect(existsSync(settingsDb()), expected).toBe(false);
    }
  });

  it("no usable text (a video without an ok transcript, a not accepted or unknown id) is refused no_text and creates no file", async () => {
    for (const id of [IDS.ncOld, IDS.pending, "vidNope00000"]) {
      const c = collect();
      const r = await runSettingsPreview(env, req({ itemId: id }), c.emit, base({ agent: never }));
      expect(r, id).toEqual({ state: "refused", refusal: "no_text" });
      expect(c.events.at(-1)).toEqual({ type: "error", reason: "no_text" });
    }
    expect(existsSync(settingsDb())).toBe(false);
  });

  it("a malformed request is refused invalid before anything runs", async () => {
    const bad: Partial<PreviewRequest>[] = [
      { text: "   " },
      { text: "x".repeat(MAX_PROMPT_CHARS + 1) },
      { text: "a\0b" },
      { model: "claude-haiku-9" },
      { kind: "summarise-post" }, // a video id with the post prompt
      { kind: "nope" as never },
    ];
    for (const o of bad) {
      const r = await runSettingsPreview(env, req(o), collect().emit, base({ agent: never }));
      expect(r, JSON.stringify(o).slice(0, 40)).toEqual({ state: "refused", refusal: "invalid" });
    }
    expect(existsSync(settingsDb())).toBe(false);
  });

  it("a second preview while one runs is busy and the agent is not called", async () => {
    let release!: () => void;
    const slow: PreviewAgent = () => new Promise((resolve) => (release = () => resolve(complete())));
    const first = runSettingsPreview(env, req(), collect().emit, base({ agent: slow }));
    await new Promise((r) => setTimeout(r, 20));
    const second = await runSettingsPreview(env, req(), collect().emit, base({ agent: never }));
    expect(second).toEqual({ state: "busy" });
    release();
    expect(await first).toMatchObject({ status: "done" });
  });

  it("Stop (the running turn id) ends the preview as stopped and the row is stopped", async () => {
    const waits: PreviewAgent = (input) => new Promise((resolve) => input.signal.addEventListener("abort", () => resolve({ kind: "stopped", reason: "aborted", cause: "none" })));
    const c = collect();
    const p = runSettingsPreview(env, req(), c.emit, base({ agent: waits }));
    await new Promise((r) => setTimeout(r, 20));
    const meta = c.events[0] as Extract<PreviewEvent, { type: "meta" }>;
    expect(stopTurn(meta.turnId)).toBe(true);
    expect(await p).toMatchObject({ state: "finished", status: "stopped", reason: "stopped" });
    expect(c.events.map((e) => e.type)).toEqual(["meta", "stopped"]);
    const db = new Database(settingsDb(), { readonly: true });
    expect(db.prepare("SELECT status FROM previews").all()).toEqual([{ status: "stopped" }]);
    db.close();
  });

  it("a rejected limit writes the chat pause, ends paused with the reset instant and is not retried", async () => {
    const until = new Date(NOON.getTime() + 3600_000);
    let calls = 0;
    const agent: PreviewAgent = async () => {
      calls += 1;
      return { kind: "limit", reason: "x", cause: "rejected", limitType: "five_hour", resetsAt: until };
    };
    const c = collect();
    const r = await runSettingsPreview(env, req(), c.emit, base({ agent }));
    expect(r).toMatchObject({ state: "finished", status: "paused", reason: "limit" });
    expect(c.events.at(-1)).toEqual({ type: "paused", reason: "limit", until });
    expect(readPause(env, NOON)).toMatchObject({ reason: "limit" });
    expect(calls).toBe(1);
    expect(lines).toEqual([`portal: settings_preview=paused reason=limit limit_type=five_hour until=${until.toISOString()} cause=rejected`]);
  });

  it("an error or an auth failure ends failed with a fixed word", async () => {
    for (const [kind, reason] of [["error", "error"], ["auth", "auth"]] as const) {
      const c = collect();
      const r = await runSettingsPreview(env, req(), c.emit, base({ agent: agentOf({ kind, reason: "Bearer secret-detail", cause: "status_500" }) }));
      expect(r).toMatchObject({ state: "finished", status: "failed", reason });
      expect(c.events.at(-1)).toEqual({ type: "error", reason });
    }
    expect(lines.join("\n")).not.toContain("secret-detail");
  });

  it("an agent that throws ends failed with cause query_failed and a failed row", async () => {
    const throws: PreviewAgent = async () => {
      throw new Error("Bearer secret-detail");
    };
    const c = collect();
    const r = await runSettingsPreview(env, req(), c.emit, base({ agent: throws }));
    expect(r).toMatchObject({ state: "finished", status: "failed", reason: "error" });
    expect(c.events.map((e) => e.type)).toEqual(["meta", "error"]);
    expect(lines).toEqual(["portal: settings_preview=failed reason=error cause=query_failed"]);
    const db = new Database(settingsDb(), { readonly: true });
    expect(db.prepare("SELECT status FROM previews").all()).toEqual([{ status: "failed" }]);
    db.close();
  });

  it("a client disconnect (the request signal) ends the preview stopped with cause disconnected", async () => {
    const waits: PreviewAgent = (input) => new Promise((resolve) => input.signal.addEventListener("abort", () => resolve({ kind: "stopped", reason: "aborted", cause: "none" })));
    const ctrl = new AbortController();
    const c = collect();
    const p = runSettingsPreview(env, req(), c.emit, base({ agent: waits, signal: ctrl.signal }));
    await new Promise((r) => setTimeout(r, 20));
    ctrl.abort();
    expect(await p).toMatchObject({ state: "finished", status: "stopped", reason: "disconnected" });
    expect(c.events.at(-1)).toEqual({ type: "stopped", reason: "disconnected" });
    expect(lines).toEqual(["portal: settings_preview=stopped reason=disconnected cause=disconnected"]);
    const db = new Database(settingsDb(), { readonly: true });
    expect(db.prepare("SELECT status FROM previews").all()).toEqual([{ status: "stopped" }]);
    db.close();
  });

  it("a run that starts during the preview ends it paused run_active", async () => {
    const waits: PreviewAgent = (input) => new Promise((resolve) => input.signal.addEventListener("abort", () => resolve({ kind: "stopped", reason: "aborted", cause: "none" })));
    const c = collect();
    const p = runSettingsPreview(env, req(), c.emit, base({ agent: waits, pollMs: 10 }));
    await new Promise((r) => setTimeout(r, 20));
    writeFileSync(join(s.root, "data", "run-active"), `mode=daily started=${Math.floor(NOON.getTime() / 1000)}\n`);
    expect(await p).toMatchObject({ status: "paused", reason: "run_active" });
    expect(c.events.at(-1)).toEqual({ type: "paused", reason: "run_active" });
  });

  it("a settings.db newer than the code answers unavailable, logs settings_db=error and never calls the agent", async () => {
    new Database(settingsDb()).pragma("user_version = 99");
    const c = collect();
    const r = await runSettingsPreview(env, req(), c.emit, base({ agent: never }));
    expect(r).toEqual({ state: "refused", refusal: "unavailable" });
    expect(c.events.at(-1)).toEqual({ type: "error", reason: "unavailable" });
    expect(lines.some((l) => l.startsWith("portal: settings_db=error"))).toBe(true);
  });

  it("the journal carries fixed words only, never the prompt or the item id", async () => {
    await runSettingsPreview(env, req(), collect().emit, base({ agent: agentOf(complete()) }));
    await runSettingsPreview(env, req(), collect().emit, base({ agent: agentOf({ kind: "error", reason: "r", cause: "other" }) }));
    expect(lines).toEqual(["portal: settings_preview=done reason=none cause=none", "portal: settings_preview=failed reason=error cause=other"]);
    for (const l of lines) {
      expect(l).not.toContain(SECRET_PROMPT);
      expect(l).not.toContain(IDS.ready);
    }
  });
});
