import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appendUserMessage, closeChatDbs, createThread, setPause, startAssistantMessage } from "../db/chat";
import { closeSettingsDbs, beginPreview, settingsDbPath } from "../db/settings";
import { closeShareDbs, createShare } from "../db/share";
import { resetPortalLog } from "../portal/log";
import { noteUsageWriteFault, resetUsageWriteFaults } from "../usage/write-faults";
import { CHAT_DAILY_TURNS, chatAvailability, chatMode, resolveClaudeExecutable, runActiveMarker, runAvailability, StoreFault } from "./guards";

let root: string;
let env: Record<string, string | undefined>;
const ITEM = {
  state: "ready" as const,
  summary: { tldr: "t", whats_new: [], for_whom: "f", verdict: "watch" as const, verdict_reason: "r", highlights: [], tags: [] },
  text: { kind: "transcript" as const, text: "x", complete: true },
};
// Tuesday 2026-11-17, Warsaw is UTC+1 (winter). 12:00 Warsaw is far from every quiet window.
const NOON = new Date("2026-11-17T11:00:00.000Z");
const warsaw = (iso: string) => new Date(iso); // readability: the argument is UTC, comments give Warsaw time
const BIN = { claudeExecutable: "/x/claude" };
const marker = (body: string) => writeFileSync(join(root, "data", "run-active"), body);
const lines: string[] = [];
const log = { logError: (l: string) => lines.push(l) };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "chat-guards-"));
  mkdirSync(join(root, "data"));
  env = { AI_DIGEST_ENGINE_ROOT: root, CLAUDE_CODE_OAUTH_TOKEN: "tok" };
  lines.length = 0;
  resetPortalLog();
  resetUsageWriteFaults();
});
afterEach(() => {
  resetUsageWriteFaults();
  closeChatDbs();
  closeShareDbs();
  closeSettingsDbs();
  rmSync(root, { recursive: true, force: true });
});

describe("chatAvailability", () => {
  it("answers ok when nothing refuses", () => {
    expect(chatAvailability(env, ITEM, NOON, BIN)).toEqual({ state: "ok" });
  });

  it("is disabled without a token, with an API key set, or without the CLI binary", () => {
    expect(chatAvailability({ ...env, CLAUDE_CODE_OAUTH_TOKEN: undefined }, ITEM, NOON, BIN).state).toBe("disabled");
    expect(chatAvailability({ ...env, CLAUDE_CODE_OAUTH_TOKEN: "  " }, ITEM, NOON, BIN).state).toBe("disabled");
    expect(chatAvailability({ ...env, ANTHROPIC_API_KEY: "sk-secret" }, ITEM, NOON, BIN)).toEqual({ state: "disabled", reason: "api_key" });
    expect(chatAvailability(env, ITEM, NOON, { claudeExecutable: null }).state).toBe("disabled");
  });

  it("refuses an item without usable context", () => {
    for (const state of ["no_transcript", "summary_failed", "waiting", "invalid"] as const) {
      expect(chatAvailability(env, { ...ITEM, state }, NOON, BIN).state).toBe("no_context");
    }
    expect(chatAvailability(env, { ...ITEM, text: null }, NOON, BIN).state).toBe("no_context");
  });

  it("applies the refusals in the documented order", () => {
    const t = createThread(env, "v1", "T", NOON);
    setPause(env, new Date(NOON.getTime() + 3600_000), "limit", NOON);
    const inWindow = new Date("2026-11-17T04:00:00.000Z"); // 05:00 Warsaw
    marker(`mode=daily started=${Math.floor(inWindow.getTime() / 1000) - 60}\n`);
    const bad = { ...ITEM, state: "waiting" as const };
    expect(chatAvailability({ ...env, CLAUDE_CODE_OAUTH_TOKEN: undefined }, bad, inWindow, BIN).state).toBe("disabled");
    expect(chatAvailability(env, bad, inWindow, BIN).state).toBe("no_context");
    expect(chatAvailability(env, ITEM, inWindow, BIN).state).toBe("run_active");
    rmSync(join(root, "data", "run-active"));
    expect(chatAvailability(env, ITEM, inWindow, BIN).state).toBe("window");
    expect(t).toBeGreaterThan(0);
    setPause(env, new Date(NOON.getTime() + 3600_000), "limit", NOON);
    expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("paused");
  });

  describe("run-active marker", () => {
    const sec = (d: Date) => Math.floor(d.getTime() / 1000);
    it("refuses while a fresh marker exists", () => {
      marker(`mode=daily started=${sec(NOON) - 3600}\n`);
      expect(chatAvailability(env, ITEM, NOON, BIN)).toMatchObject({ state: "run_active" });
    });
    it.each([
      ["daily", 3.5 * 3600],
      ["friday", 3 * 3600 + 20 * 60],
      ["tuesday", 3 * 3600 + 20 * 60],
      ["backup", 30 * 60],
      ["check", 15 * 60],
      ["other", 4 * 3600],
    ])("ignores a stale %s marker and logs it once", (mode, age) => {
      marker(`mode=${mode} started=${sec(NOON) - age - 60}\n`);
      expect(chatAvailability(env, ITEM, NOON, { ...BIN, log }).state).toBe("ok");
      chatAvailability(env, ITEM, NOON, { ...BIN, log });
      expect(lines).toEqual([`portal: run_active=stale mode=${mode}`]);
    });
    it("still refuses just inside the stale age", () => {
      marker(`mode=check started=${sec(NOON) - 14 * 60}\n`);
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("run_active");
    });
    it("counts a body it cannot read as active with the 4 h age (from the file time)", () => {
      marker("garbage\n");
      const fresh = new Date(NOON.getTime() - 3600_000);
      utimesSync(join(root, "data", "run-active"), fresh, fresh);
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("run_active");
      const old = new Date(NOON.getTime() - 5 * 3600_000);
      utimesSync(join(root, "data", "run-active"), old, old);
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("ok");
    });
    it("answers by the window alone when there is no marker (new image, old wrapper)", () => {
      expect(runActiveMarker(env, NOON)).toBeNull();
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("ok");
      expect(chatAvailability(env, ITEM, new Date("2026-11-17T04:30:00.000Z"), BIN).state).toBe("window");
    });
  });

  describe("quiet windows (Europe/Warsaw)", () => {
    const at = (iso: string) => chatAvailability(env, ITEM, warsaw(iso), BIN).state;
    it.each([
      ["2026-11-17T02:19:00Z", "ok"], // 03:19
      ["2026-11-17T02:20:00Z", "window"], // 03:20
      ["2026-11-17T02:49:00Z", "window"], // 03:49
      ["2026-11-17T02:50:00Z", "ok"], // 03:50
      ["2026-11-17T03:49:00Z", "ok"], // 04:49
      ["2026-11-17T03:50:00Z", "window"], // 04:50
      ["2026-11-17T04:59:00Z", "window"], // 05:59
      ["2026-11-17T05:00:00Z", "window"], // 06:00 (Tuesday, two-weekly-editions)
      ["2026-11-18T05:00:00Z", "ok"], // Wed 06:00
      ["2026-11-20T03:49:00Z", "ok"], // Fri 04:49
      ["2026-11-20T04:50:00Z", "window"], // Fri 05:50
      ["2026-11-20T05:00:00Z", "window"], // Fri 06:00
      ["2026-11-20T07:29:00Z", "window"], // Fri 08:29
      ["2026-11-20T07:30:00Z", "ok"], // Fri 08:30
      ["2026-11-20T08:04:00Z", "ok"], // Fri 09:04
      ["2026-11-20T08:05:00Z", "window"], // Fri 09:05
      ["2026-11-20T08:29:00Z", "window"], // Fri 09:29
      ["2026-11-20T08:30:00Z", "ok"], // Fri 09:30
    ])("%s is %s", (iso, expected) => {
      expect(at(iso)).toBe(expected);
    });
    it.each([
      ["2026-11-17T04:50:00Z", "window"], // Tue 05:50
      ["2026-11-17T07:29:00Z", "window"], // Tue 08:29
      ["2026-11-17T07:30:00Z", "ok"], // Tue 08:30
      ["2026-11-17T08:05:00Z", "window"], // Tue 09:05
      ["2026-11-17T08:30:00Z", "ok"], // Tue 09:30
      ["2026-11-18T05:00:00Z", "ok"], // Wed 06:00: only Tuesday and Friday carry the digest windows
      ["2026-11-18T08:05:00Z", "ok"], // Wed 09:05
      ["2026-11-21T05:00:00Z", "ok"], // Sat 06:00
      ["2026-11-16T05:00:00Z", "ok"], // Mon 06:00
    ])("Tuesday and Friday carry the digest windows: %s is %s", (iso, expected) => {
      expect(at(iso)).toBe(expected);
    });
    it("holds across a DST change (04:49/04:50 Warsaw on both sides of 2026-03-29)", () => {
      expect(at("2026-03-28T03:50:00Z")).toBe("window"); // 04:50 CET
      expect(at("2026-03-29T02:50:00Z")).toBe("window"); // 04:50 CEST
      expect(at("2026-03-29T02:49:00Z")).toBe("ok"); // 04:49 CEST
      expect(at("2026-03-29T04:00:00Z")).toBe("ok"); // 06:00 CEST
    });
    it("gives the end of the window as `until`", () => {
      const r = chatAvailability(env, ITEM, new Date("2026-11-17T04:00:00.000Z"), BIN);
      expect(r).toEqual({ state: "window", until: new Date("2026-11-17T05:00:00.000Z") });
    });
  });

  it("refuses while a pause is in the future and not after it", () => {
    setPause(env, new Date(NOON.getTime() + 60_000), "limit", NOON);
    expect(chatAvailability(env, ITEM, NOON, BIN)).toEqual({ state: "paused", until: new Date(NOON.getTime() + 60_000) });
    expect(chatAvailability(env, ITEM, new Date(NOON.getTime() + 61_000), BIN).state).toBe("ok");
  });

  describe("daily budget", () => {
    const fill = (n: number, when: Date) => {
      const t = createThread(env, "v1", "T", when);
      for (let i = 0; i < n; i += 1) startAssistantMessage(env, t, appendUserMessage(env, t, "q", when), null, when);
    };
    it("is open at 29 turns and spent at 30", () => {
      expect(CHAT_DAILY_TURNS).toBe(30);
      fill(29, new Date("2026-11-17T08:00:00.000Z"));
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("ok");
      fill(1, new Date("2026-11-17T08:30:00.000Z"));
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("budget");
    });
    it("sums chat turns and share generations: 29 turns plus 1 generation is spent", () => {
      fill(29, new Date("2026-11-17T08:00:00.000Z"));
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("ok");
      createShare(env, { itemId: "v1", threadId: 1, language: "en", model: null }, new Date("2026-11-17T08:30:00.000Z"));
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("budget");
    });
    it("works without share.db and does not create it", () => {
      fill(1, new Date("2026-11-17T08:00:00.000Z"));
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("ok");
      expect(existsSync(join(root, "data", "share.db"))).toBe(false);
    });
    it("counts from Warsaw midnight, not UTC midnight", () => {
      fill(30, new Date("2026-11-16T22:30:00.000Z")); // 23:30 Warsaw yesterday
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("ok");
      fill(30, new Date("2026-11-16T23:30:00.000Z")); // 00:30 Warsaw today
      expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("budget");
    });
  });

  describe("an accepted E2E fake", () => {
    const fake = { fake: true, claudeExecutable: null };
    it("counts as a token and needs no binary", () => {
      expect(chatAvailability({ AI_DIGEST_ENGINE_ROOT: root }, ITEM, NOON, fake).state).toBe("ok");
    });
    it("answers ok inside a quiet window, while the marker still refuses it", () => {
      const inWindow = new Date("2026-11-17T04:00:00.000Z");
      const e = { AI_DIGEST_ENGINE_ROOT: root };
      expect(chatAvailability(e, ITEM, inWindow, fake).state).toBe("ok");
      marker(`mode=daily started=${Math.floor(inWindow.getTime() / 1000) - 60}\n`);
      expect(chatAvailability(e, ITEM, inWindow, fake).state).toBe("run_active");
    });
    it("is still refused by a pause and by an API key", () => {
      const e = { AI_DIGEST_ENGINE_ROOT: root };
      setPause(e, new Date(NOON.getTime() + 60_000), "limit", NOON);
      expect(chatAvailability(e, ITEM, NOON, fake).state).toBe("paused");
      expect(chatAvailability({ ...e, ANTHROPIC_API_KEY: "k" }, ITEM, NOON, fake).state).toBe("disabled");
    });
  });
});

describe("resolveClaudeExecutable", () => {
  it("resolves the bundled binary of this checkout (pnpm layout, platform package not hoisted)", () => {
    const path = resolveClaudeExecutable();
    expect(path).toMatch(/claude-agent-sdk-[a-z0-9-]+\/claude$/);
  });

  function layout(platformPkg: string) {
    const app = join(root, "app");
    const store = join(root, "app", "node_modules", ".pnpm");
    const sdkReal = join(store, "sdk@1", "node_modules", "@anthropic-ai", "claude-agent-sdk");
    const platReal = join(store, "plat@1", "node_modules", "@anthropic-ai", platformPkg);
    mkdirSync(sdkReal, { recursive: true });
    mkdirSync(platReal, { recursive: true });
    writeFileSync(join(sdkReal, "package.json"), JSON.stringify({ name: "@anthropic-ai/claude-agent-sdk", version: "1.0.0" }));
    writeFileSync(join(platReal, "package.json"), JSON.stringify({ name: `@anthropic-ai/${platformPkg}`, version: "1.0.0" }));
    writeFileSync(join(platReal, "claude"), "#!/bin/sh\n");
    symlinkSync(platReal, join(store, "sdk@1", "node_modules", "@anthropic-ai", platformPkg));
    mkdirSync(join(app, "node_modules", "@anthropic-ai"), { recursive: true });
    symlinkSync(sdkReal, join(app, "node_modules", "@anthropic-ai", "claude-agent-sdk"));
    mkdirSync(join(app, "portal"));
    return { app, platReal };
  }

  it("finds the platform package from the working directory's parent (image: /app/portal -> /app)", () => {
    const { app, platReal } = layout("claude-agent-sdk-linux-x64");
    const found = resolveClaudeExecutable({ cwd: join(app, "portal"), platform: "linux", arch: "x64" });
    expect(found).not.toBeNull();
    expect(found!.endsWith("/claude-agent-sdk-linux-x64/claude")).toBe(true);
    expect(found!.replace(/^\/private/, "")).toContain(platReal.replace(/^\/private/, "").replace(/\/claude$/, ""));
  });

  it("falls back to the musl package and answers null when the platform package is absent", () => {
    const { app } = layout("claude-agent-sdk-linux-arm64-musl");
    expect(resolveClaudeExecutable({ cwd: join(app, "portal"), platform: "linux", arch: "arm64" })).not.toBeNull();
    expect(resolveClaudeExecutable({ cwd: join(app, "portal"), platform: "linux", arch: "x64" })).toBeNull();
    expect(resolveClaudeExecutable({ cwd: join(root, "nowhere"), platform: "linux", arch: "x64" })).toBeNull();
  });
});

describe("chatMode reasons", () => {
  const T = "tok";
  const found = { claudeExecutable: "/app/claude" };
  const none = { claudeExecutable: null };

  it("reports the reasons in the guard's order, with bin resolved independently", () => {
    expect(chatMode({ ANTHROPIC_API_KEY: "sk-x", CLAUDE_CODE_OAUTH_TOKEN: T }, found)).toEqual({ mode: "disabled", reason: "api_key", bin: "found" });
    expect(chatMode({ ANTHROPIC_API_KEY: "sk-x" }, none)).toEqual({ mode: "disabled", reason: "api_key", bin: "missing" });
    expect(chatMode({}, found)).toEqual({ mode: "disabled", reason: "no_token", bin: "found" });
    expect(chatMode({ CLAUDE_CODE_OAUTH_TOKEN: "  " }, none)).toEqual({ mode: "disabled", reason: "no_token", bin: "missing" });
    expect(chatMode({ CLAUDE_CODE_OAUTH_TOKEN: T }, none)).toEqual({ mode: "disabled", reason: "no_binary", bin: "missing" });
    expect(chatMode({ CLAUDE_CODE_OAUTH_TOKEN: T }, found)).toEqual({ mode: "enabled", bin: "found" });
  });

  it("chatAvailability carries the same reason in the same order", () => {
    const env = { CLAUDE_CODE_OAUTH_TOKEN: T };
    expect(chatAvailability({}, ITEM, NOON, BIN)).toEqual({ state: "disabled", reason: "no_token" });
    expect(chatAvailability(env, ITEM, NOON, { claudeExecutable: null })).toEqual({ state: "disabled", reason: "no_binary" });
  });
});

describe("runAvailability (the preview's guard: every refusal of chat except the context rule)", () => {
  const ok = (e = env, at = NOON, d = BIN) => runAvailability(e, at, d);

  it("answers ok for a configured portal and needs no item", () => {
    expect(ok()).toEqual({ state: "ok" });
  });

  it("refuses in the documented order: disabled, run_active, window, paused, budget", () => {
    const inWindow = new Date("2026-11-17T04:00:00.000Z"); // 05:00 Warsaw
    marker(`mode=daily started=${Math.floor(inWindow.getTime() / 1000) - 60}\n`);
    expect(runAvailability({ ...env, CLAUDE_CODE_OAUTH_TOKEN: undefined }, inWindow, BIN).state).toBe("disabled");
    expect(ok(env, inWindow).state).toBe("run_active");
    rmSync(join(root, "data", "run-active"));
    expect(ok(env, inWindow).state).toBe("window");
    setPause(env, new Date(NOON.getTime() + 3600_000), "limit", NOON);
    expect(ok().state).toBe("paused");
  });

  it("refuses with the same disabled reasons as chat", () => {
    expect(runAvailability({ ...env, ANTHROPIC_API_KEY: "sk-secret" }, NOON, BIN)).toEqual({ state: "disabled", reason: "api_key" });
    expect(runAvailability(env, NOON, { claudeExecutable: null })).toEqual({ state: "disabled", reason: "no_binary" });
  });

  it("counts a preview in the one daily budget: 29 chat turns plus one preview refuse, 29 alone do not", () => {
    const t = createThread(env, "v1", "T", NOON);
    for (let i = 0; i < CHAT_DAILY_TURNS - 1; i += 1) {
      const u = appendUserMessage(env, t, `q${i}`, NOON);
      startAssistantMessage(env, t, u, "m", NOON);
    }
    expect(ok().state).toBe("ok");
    expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("ok");
    beginPreview(env, { kind: "summarise", model: "m", promptSha256: "x" }, NOON);
    expect(ok().state).toBe("budget");
    expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("budget");
  });

  it("creates no settings.db when it only reads", () => {
    ok();
    chatAvailability(env, ITEM, NOON, BIN);
    expect(existsSync(settingsDbPath(env)!)).toBe(false);
  });

  it("keeps chat's refusal order unchanged: no_context still comes after disabled and before run_active", () => {
    marker(`mode=daily started=${Math.floor(NOON.getTime() / 1000) - 60}\n`);
    expect(chatAvailability(env, { ...ITEM, state: "waiting" as const }, NOON, BIN).state).toBe("no_context");
    expect(chatAvailability(env, ITEM, NOON, BIN).state).toBe("run_active");
  });

  it("a settings.db newer than the code makes both guards throw (fail closed), never an unbudgeted turn", () => {
    const path = settingsDbPath(env)!;
    const db = new Database(path);
    db.pragma("user_version = 99");
    db.close();
    expect(() => ok()).toThrow();
    expect(() => chatAvailability(env, ITEM, NOON, BIN)).toThrow();
  });
});

describe("the usage write-fault breaker closes the guards", () => {
  const close = () => {
    for (let i = 0; i < 3; i += 1) noteUsageWriteFault(NOON);
  };

  it("chatAvailability and runAvailability throw StoreFault(usage) while it is closed, and answer ok otherwise", () => {
    expect(chatAvailability(env, ITEM, NOON, BIN)).toEqual({ state: "ok" });
    expect(runAvailability(env, NOON, BIN)).toEqual({ state: "ok" });
    close();
    for (const call of [() => chatAvailability(env, ITEM, NOON, BIN), () => runAvailability(env, NOON, BIN)]) {
      try {
        call();
        expect.unreachable();
      } catch (e) {
        expect(e).toBeInstanceOf(StoreFault);
        expect((e as StoreFault).store).toBe("usage");
        expect(((e as StoreFault).cause as Error).name).toBe("UsageWriteClosed");
      }
    }
  });

  it("a configuration refusal still comes first", () => {
    close();
    expect(chatAvailability({ ...env, CLAUDE_CODE_OAUTH_TOKEN: undefined }, ITEM, NOON, BIN).state).toBe("disabled");
  });
});
