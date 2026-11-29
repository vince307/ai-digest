import type { query } from "@anthropic-ai/claude-agent-sdk";
import { execSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetPortalLog } from "../portal/log";
import { createChatAgent, childEnv } from "./agent";
import { createE2eQuery } from "./e2e-query";
import { chatQueryFor, fakeAccepted, resetQuerySourceLog } from "./query-source";

let e2e: string;
const lines: string[] = [];
const log = (l: string) => lines.push(l);
const sdk = { query: (() => ({}) as never) as unknown as typeof query };

beforeEach(() => {
  e2e = mkdtempSync(join(tmpdir(), "chat-qs-"));
  mkdirSync(join(e2e, "root"));
  lines.length = 0;
  resetQuerySourceLog();
  resetPortalLog();
});
afterEach(() => rmSync(e2e, { recursive: true, force: true }));

const fakeEnv = (over: Record<string, string | undefined> = {}) => ({
  AI_DIGEST_CHAT_FAKE: "1",
  AI_DIGEST_E2E_DIR: e2e,
  AI_DIGEST_ENGINE_ROOT: join(e2e, "root"),
  ...over,
});

describe("chatQueryFor", () => {
  it("accepts the fake only with the flag, the E2E dir and a root strictly inside it", () => {
    expect(fakeAccepted(fakeEnv())).toBe(true);
    expect(chatQueryFor(fakeEnv(), { log })?.mode).toBe("fake");
    expect(lines).toEqual([]);
  });

  it("refuses the fake without AI_DIGEST_E2E_DIR and logs it once per process", () => {
    const env = fakeEnv({ AI_DIGEST_E2E_DIR: undefined, CLAUDE_CODE_OAUTH_TOKEN: "t" });
    expect(fakeAccepted(env)).toBe(false);
    expect(chatQueryFor(env, { log })?.mode).toBe("sdk");
    chatQueryFor(env, { log });
    expect(lines).toEqual(["portal: chat_fake=refused"]);
  });

  it("refuses the fake without the flag value 1", () => {
    expect(fakeAccepted(fakeEnv({ AI_DIGEST_CHAT_FAKE: "true" }))).toBe(false);
    expect(fakeAccepted(fakeEnv({ AI_DIGEST_CHAT_FAKE: undefined }))).toBe(false);
  });

  it.each([
    ["a root outside the E2E dir", () => join(tmpdir(), "elsewhere-root")],
    ["a sibling sharing the prefix", (e: string) => `${e}-other`],
    ["a dot-dot escape", (e: string) => join(e, "root", "..", "..", "x")],
    ["the E2E dir itself", (e: string) => e],
    ["a relative root", () => "root"],
  ])("refuses the fake for %s", (_n, rootOf) => {
    const env = fakeEnv({ AI_DIGEST_ENGINE_ROOT: rootOf(e2e) });
    expect(fakeAccepted(env)).toBe(false);
    expect(chatQueryFor(env, { log })).toBeNull();
    expect(lines).toEqual(["portal: chat_fake=refused"]);
  });

  it("falls back to the AI_DIGEST_ROOT name for the root like the portal does", () => {
    const env = fakeEnv({ AI_DIGEST_ENGINE_ROOT: undefined, AI_DIGEST_ROOT: join(e2e, "root") });
    expect(fakeAccepted(env)).toBe(true);
  });

  it("chooses the SDK when only the token is present, loading it lazily", async () => {
    const loadSdk = vi.fn(async () => sdk);
    const src = chatQueryFor({ CLAUDE_CODE_OAUTH_TOKEN: "t" }, { loadSdk, log });
    expect(src?.mode).toBe("sdk");
    expect(loadSdk).not.toHaveBeenCalled();
    expect(lines).toEqual([]);
  });

  it("returns null with no token and no accepted fake", () => {
    expect(chatQueryFor({}, { log })).toBeNull();
    expect(chatQueryFor({ CLAUDE_CODE_OAUTH_TOKEN: "  " }, { log })).toBeNull();
  });
});

describe("createE2eQuery", () => {
  type M = Record<string, unknown> & { rate_limit_info?: unknown };
  async function collect(prompt: string, signal?: AbortSignal): Promise<M[]> {
    const q = createE2eQuery({ delayMs: 0, now: () => new Date("2026-11-17T10:00:00.000Z") });
    const out: M[] = [];
    const ac = new AbortController();
    signal?.addEventListener("abort", () => ac.abort());
    for await (const m of q({ prompt, options: { abortController: ac } } as never) as AsyncIterable<M>) out.push(m);
    return out;
  }

  it("yields init (no API key), 20 chunks of Polish text and a success result", async () => {
    const msgs = await collect("Pytanie: Co to?");
    expect(msgs[0]).toMatchObject({ type: "system", subtype: "init", apiKeySource: "none" });
    // 20 text deltas plus the two usage events (message_start, message_delta) of usage metering.
    const deltas = msgs.filter((m) => m.type === "stream_event" && (m.event as { type: string }).type === "content_block_delta");
    expect(deltas).toHaveLength(20);
    expect(msgs.at(-1)).toMatchObject({ type: "result", subtype: "success", is_error: false });
  });

  it("feeds the real adapter, which completes with the whole reply", async () => {
    const q = createE2eQuery({ delayMs: 0 });
    const agent = createChatAgent({ query: q, claudeExecutable: null, env: childEnv({}) });
    const seen: string[] = [];
    const out = await agent({ systemPrompt: "S", prompt: "Pytanie: Co to?", signal: new AbortController().signal, onDelta: (t) => seen.push(t) });
    expect(out.kind).toBe("complete");
    expect(seen).toHaveLength(20);
    expect(out.text).toBe(seen.join(""));
    expect(out.text.length).toBeGreaterThan(40);
  });

  it("[e2e:limit] yields a rejected rate_limit_event one hour ahead", async () => {
    const msgs = await collect("Pytanie: proszę [e2e:limit]");
    const ev = msgs.find((m) => m.type === "rate_limit_event");
    expect(ev?.rate_limit_info).toMatchObject({ status: "rejected", resetsAt: Math.floor(new Date("2026-11-17T11:00:00.000Z").getTime() / 1000) });
    const q = createE2eQuery({ delayMs: 0, now: () => new Date("2026-11-17T10:00:00.000Z") });
    const agent = createChatAgent({ query: q, claudeExecutable: null, env: childEnv({}) });
    const out = await agent({ systemPrompt: "S", prompt: "Pytanie: [e2e:limit]", signal: new AbortController().signal, onDelta: () => {} });
    expect(out.kind).toBe("limit");
  });

  it("[e2e:warning] yields an allowed_warning event and the adapter still completes with the whole reply", async () => {
    const msgs = await collect("Pytanie: [e2e:warning]");
    expect(msgs.filter((m) => m.type === "rate_limit_event").map((m) => m.rate_limit_info)).toContainEqual(expect.objectContaining({ status: "allowed_warning" }));
    const q = createE2eQuery({ delayMs: 0 });
    const agent = createChatAgent({ query: q, claudeExecutable: null, env: childEnv({}) });
    const out = await agent({ systemPrompt: "S", prompt: "Pytanie: [e2e:warning]", signal: new AbortController().signal, onDelta: () => {} });
    expect(out.kind).toBe("complete");
    expect(out.limitWarning).toBe("five_hour");
  });

  it("[e2e:long] streams 40 line chunks and the result equals the joined deltas", async () => {
    const msgs = await collect("Pytanie: [e2e:long]");
    const deltas = msgs
      .filter((m) => m.type === "stream_event" && (m.event as { type: string }).type === "content_block_delta")
      .map((m) => (m.event as { delta: { text: string } }).delta.text);
    expect(deltas).toHaveLength(40);
    expect(deltas.every((d) => d.endsWith("\n"))).toBe(true);
    expect(deltas.at(-1)).toContain("Linia 40");
    expect(msgs.at(-1)).toMatchObject({ type: "result", is_error: false, result: deltas.join("") });
  });

  it("[e2e:long] is unreachable unless the fake is accepted: refused guards hand out no scripted query", () => {
    expect(chatQueryFor({ AI_DIGEST_CHAT_FAKE: "1" }, { log })).toBeNull();
    expect(chatQueryFor(fakeEnv({ AI_DIGEST_CHAT_FAKE: undefined }), { log })).toBeNull();
    expect(chatQueryFor(fakeEnv({ AI_DIGEST_E2E_DIR: undefined }), { log })).toBeNull();
    expect(chatQueryFor(fakeEnv({ AI_DIGEST_ENGINE_ROOT: "/srv/engine" }), { log })).toBeNull();
    // With a token a refused fake gets the real SDK, never the scripted query.
    expect(chatQueryFor({ AI_DIGEST_CHAT_FAKE: "1", CLAUDE_CODE_OAUTH_TOKEN: "t" }, { log, loadSdk: async () => sdk })?.mode).toBe("sdk");
    expect(chatQueryFor(fakeEnv(), { log })?.mode).toBe("fake");
  });

  it("the marker text exists in no other non-test source file", () => {
    const hits = execSync(`grep -rl "e2e:long" src --include=*.ts --include=*.tsx || true`, { encoding: "utf8" })
      .split("\n")
      .filter((f) => f && !f.endsWith(".test.ts"));
    expect(hits).toEqual(["src/core/chat/e2e-query.ts"]);
  });

  it("[e2e:auth] yields a 401 result the adapter classifies as auth", async () => {
    const q = createE2eQuery({ delayMs: 0 });
    const agent = createChatAgent({ query: q, claudeExecutable: null, env: childEnv({}) });
    const out = await agent({ systemPrompt: "S", prompt: "Pytanie: [e2e:auth]", signal: new AbortController().signal, onDelta: () => {} });
    expect(out.kind).toBe("auth");
  });

  it("[e2e:error] yields an error result", async () => {
    const msgs = await collect("Pytanie: [e2e:error]");
    expect(msgs.at(-1)).toMatchObject({ type: "result", is_error: true });
  });

  it("only looks at the question, not at the history before it", async () => {
    const msgs = await collect("Ty: stare [e2e:limit]\nClaude: ok\n\nPytanie: nowe");
    const events = msgs.filter((m) => m.type === "rate_limit_event");
    expect(events).toHaveLength(1);
    expect(events[0].rate_limit_info).toMatchObject({ status: "allowed" });
  });

  const NOW_S = Math.floor(new Date("2026-11-17T10:00:00.000Z").getTime() / 1000);
  const PLAN_INFO = {
    status: "allowed",
    rateLimitType: "five_hour",
    resetsAt: NOW_S + 3600,
    unifiedWindows: {
      five_hour: { utilization: 0.42, resetsAt: NOW_S + 3600, status: "allowed" },
      seven_day: { utilization: 0.17, resetsAt: NOW_S + 3 * 86400, status: "allowed" },
    },
  };

  it("a normal chat answer starts with exactly one allowed event carrying both plan windows", async () => {
    const msgs = await collect("Pytanie: Co to?");
    const events = msgs.filter((m) => m.type === "rate_limit_event");
    expect(events).toHaveLength(1);
    expect(events[0].rate_limit_info).toEqual(PLAN_INFO);
    expect(msgs.indexOf(events[0])).toBe(1);
  });

  it("the warning answer carries the allowed_warning event plus the plan event; share and preview answers carry the plan event", async () => {
    const warn = (await collect("Pytanie: [e2e:warning]")).filter((m) => m.type === "rate_limit_event").map((m) => (m.rate_limit_info as { status: string }).status);
    expect(warn.sort()).toEqual(["allowed", "allowed_warning"]);
    const share = await collect("Tytuł: x\n\nZadanie: podsumowanie dla zespołu (pl)");
    expect(share.filter((m) => m.type === "rate_limit_event").map((m) => m.rate_limit_info)).toEqual([PLAN_INFO]);
    const q = createE2eQuery({ delayMs: 0, now: () => new Date("2026-11-17T10:00:00.000Z") });
    const prev: M[] = [];
    for await (const m of q({ prompt: "x", options: { outputFormat: { type: "json_schema" }, systemPrompt: "kandydat" } } as never) as AsyncIterable<M>) prev.push(m);
    expect(prev.filter((m) => m.type === "rate_limit_event").map((m) => m.rate_limit_info)).toEqual([PLAN_INFO]);
  });

  it("[e2e:limit], [e2e:auth] and [e2e:error] carry no plan event", async () => {
    for (const marker of ["[e2e:auth]", "[e2e:error]"]) {
      expect((await collect(`Pytanie: ${marker}`)).some((m) => m.type === "rate_limit_event")).toBe(false);
    }
    const limit = (await collect("Pytanie: [e2e:limit]")).filter((m) => m.type === "rate_limit_event");
    expect(limit).toHaveLength(1);
    expect(limit[0].rate_limit_info).toMatchObject({ status: "rejected" });
  });

  describe("share reply", () => {
    const task = (lang: string) => `Tytuł: x\n\nWybrane odpowiedzi z rozmowy (dane):\n<odpowiedz>\nA\n</odpowiedz>\n\nZadanie: podsumowanie dla zespołu (${lang})`;
    async function reply(prompt: string) {
      const q = createE2eQuery({ delayMs: 0 });
      const agent = createChatAgent({ query: q, claudeExecutable: null, env: childEnv({}) });
      const seen: string[] = [];
      const out = await agent({ systemPrompt: "S", prompt, signal: new AbortController().signal, onDelta: (t) => seen.push(t) });
      return { out, seen };
    }

    it("answers the share task line with a subject line and four English sections, in chunks", async () => {
      const { out, seen } = await reply(task("en"));
      expect(out.kind).toBe("complete");
      expect(seen.length).toBeGreaterThan(5);
      expect(out.text.split("\n")[0]).toMatch(/^Subject: \S/);
      for (const h of ["## Context", "## Key insight", "## How it applies", "## Next step"]) expect(out.text).toContain(h);
    });

    it("answers a Polish task line with the Polish headings and Temat is not needed", async () => {
      const { out } = await reply(task("pl"));
      for (const h of ["## Kontekst", "## Najważniejszy wniosek", "## Jak to zastosować", "## Następny krok"]) expect(out.text).toContain(h);
    });

    it("leaves the chat reply unchanged for a chat prompt", async () => {
      const { out, seen } = await reply("Pytanie: Co to?");
      expect(seen).toHaveLength(20);
      expect(out.text).not.toContain("## Context");
    });
  });

  it("stops when the abort signal fires", async () => {
    const q = createE2eQuery({ delayMs: 20 });
    const ac = new AbortController();
    const it = (q({ prompt: "Pytanie: x", options: { abortController: ac } } as never) as AsyncIterable<M>)[Symbol.asyncIterator]();
    await it.next();
    ac.abort();
    let n = 0;
    await expect(
      (async () => {
        for (;;) {
          const r = await it.next();
          if (r.done) return;
          n += 1;
        }
      })(),
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(n).toBeLessThan(5);
  });
});
