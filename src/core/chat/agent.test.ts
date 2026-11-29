import type { query } from "@anthropic-ai/claude-agent-sdk";
import { describe, expect, it } from "vitest";
import { CHAT_MODEL, childEnv, createChatAgent } from "./agent";

type Msg = Record<string, unknown>;
interface Call {
  prompt: unknown;
  options: Record<string, unknown> & { abortController: AbortController };
}
/** A script: a message list, an Error to throw, or a generator factory (for abort cases). */
type Script = Msg[] | Error | ((o: Call["options"]) => AsyncGenerator<Msg>);

function fakeQuery(scripts: Script[]) {
  const calls: Call[] = [];
  const fake = ((params: Call) => {
    calls.push(params);
    const script = scripts[calls.length - 1] ?? scripts[scripts.length - 1];
    if (typeof script === "function") return script(params.options);
    return (async function* () {
      if (script instanceof Error) throw script;
      for (const m of script) yield m;
    })();
  }) as unknown as typeof query;
  return { fake, calls };
}

const NOW = new Date("2026-11-17T10:00:00.000Z");
const ENV = {
  CLAUDE_CODE_OAUTH_TOKEN: "tok",
  HOME: "/tmp/home",
  CLAUDE_CONFIG_DIR: "/tmp/home/.claude",
  PATH: "/usr/bin",
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
};
const FIVE = ["CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC", "CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CONFIG_DIR", "HOME", "PATH"];
const init = (apiKeySource = "none"): Msg => ({ type: "system", subtype: "init", apiKeySource, model: "m" });
const delta = (text: string): Msg => ({ type: "stream_event", event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text } } });
const ok = (text = "Cześć"): Msg => ({ type: "result", subtype: "success", is_error: false, result: text });
const limitEvent = (over: Msg = {}): Msg => ({ type: "rate_limit_event", rate_limit_info: { status: "rejected", ...over } });
const failed = (over: Msg = {}): Msg => ({ type: "result", subtype: "success", is_error: true, result: "boom", ...over });

function setup(scripts: Script[], env: Record<string, string> = ENV, now: Date = NOW) {
  const q = fakeQuery(scripts);
  const agent = createChatAgent({ query: q.fake, claudeExecutable: "/bin/claude", env, now: () => now });
  const deltas: string[] = [];
  const ask = () => agent({ systemPrompt: "SYS", prompt: "PROMPT", signal: new AbortController().signal, onDelta: (t) => deltas.push(t) });
  return { ...q, ask, deltas, agent };
}

describe("createChatAgent", () => {
  it("streams text deltas in order and returns the complete text", async () => {
    const { ask, deltas, calls } = setup([[init(), delta("Cz"), delta("eść"), ok("Cześć")]]);
    const out = await ask();
    expect(deltas).toEqual(["Cz", "eść"]);
    expect(out).toMatchObject({ kind: "complete", text: "Cześć" });
    expect(calls).toHaveLength(1);
  });

  it("passes the pinned options and the prompts to query", async () => {
    const { ask, calls } = setup([[init(), ok()]]);
    await ask();
    expect(calls[0].prompt).toBe("PROMPT");
    expect(calls[0].options).toMatchObject({
      systemPrompt: "SYS",
      tools: [],
      settingSources: [],
      strictMcpConfig: true,
      persistSession: false,
      maxTurns: 1,
      includePartialMessages: true,
      model: CHAT_MODEL,
      pathToClaudeCodeExecutable: "/bin/claude",
    });
    expect(CHAT_MODEL).toBe("claude-sonnet-5-5");
    expect(calls[0].options.abortController).toBeInstanceOf(AbortController);
  });

  it("falls back to the result text when no delta arrived", async () => {
    const { ask } = setup([[init(), ok("Całość")]]);
    expect(await ask()).toMatchObject({ kind: "complete", text: "Całość" });
  });

  it.each(["ANTHROPIC_API_KEY", "apiKeyHelper", "/login managed key", "user", "project", "org", "temporary"])(
    "aborts on an API key source (%s) as auth without a delta",
    async (source) => {
      const { ask, deltas, calls } = setup([[init(source), delta("x"), ok("x")]]);
      const out = await ask();
      expect(out.kind).toBe("auth");
      expect(deltas).toEqual([]);
      expect(calls).toHaveLength(1);
    },
  );

  it.each([
    ["seconds", 1_800_000_000, new Date(1_800_000_000_000)],
    ["milliseconds", 1_800_000_000_000, new Date(1_800_000_000_000)],
  ])("ends on a rejected rate_limit_event (%s) as limit with the parsed resetsAt and limitType", async (_n, resetsAt, expected) => {
    const { ask } = setup(
      [[init(), delta("a"), limitEvent({ status: "rejected", resetsAt, rateLimitType: "seven_day" }), delta("b"), ok("ab")]],
      ENV,
      new Date(1_799_990_000_000),
    );
    const out = await ask();
    expect(out).toMatchObject({ kind: "limit", text: "a", limitType: "seven_day" });
    expect(out.resetsAt).toEqual(expected);
  });

  it("an allowed_warning rate_limit_event never pauses: the turn completes and remembers the warning", async () => {
    const { ask } = setup([[init(), limitEvent({ status: "allowed_warning", resetsAt: 1, rateLimitType: "five_hour" }), delta("a"), ok("a")]]);
    expect(await ask()).toMatchObject({ kind: "complete", text: "a", limitWarning: "five_hour" });
  });

  it("maps an unknown or missing rateLimitType to other", async () => {
    const warn = await setup([[init(), limitEvent({ status: "allowed_warning", rateLimitType: "weird" }), ok("a")]]).ask();
    expect(warn.limitWarning).toBe("other");
    const rej = await setup([[init(), limitEvent({ status: "rejected" })]]).ask();
    expect(rej).toMatchObject({ kind: "limit", limitType: "other" });
  });

  it("ignores an allowed rate_limit_event", async () => {
    const { ask } = setup([[init(), limitEvent({ status: "allowed", resetsAt: 1 }), delta("a"), ok("a")]]);
    const out = await ask();
    expect(out.kind).toBe("complete");
    expect(out.limitWarning).toBeUndefined();
  });

  it.each([
    ["absent", undefined],
    ["unparseable", "soon"],
    ["in the past", Math.floor(NOW.getTime() / 1000) - 60],
    ["more than 8 days ahead", Math.floor(NOW.getTime() / 1000) + 9 * 86400],
  ])("falls back to now + 5 h when resetsAt is %s", async (_n, resetsAt) => {
    const { ask } = setup([[init(), limitEvent({ resetsAt })]]);
    const out = await ask();
    expect(out.resetsAt).toEqual(new Date(NOW.getTime() + 5 * 3600_000));
  });

  it("treats an assistant rate_limit error and a 429 as limit", async () => {
    expect((await setup([[init(), { type: "assistant", error: "rate_limit" }, failed()]]).ask()).kind).toBe("limit");
    expect((await setup([[init(), failed({ api_error_status: 429 })]]).ask()).kind).toBe("limit");
  });

  it("treats an authentication failure and a 401 as auth", async () => {
    expect((await setup([[init(), { type: "assistant", error: "authentication_failed" }, failed()]]).ask()).kind).toBe("auth");
    expect((await setup([[init(), failed({ api_error_status: 401 })]]).ask()).kind).toBe("auth");
  });

  it("ends an other failure as error with a one-line reason", async () => {
    const out = await setup([[init(), failed({ api_error_status: 500, result: "line one\nline two" })]]).ask();
    expect(out.kind).toBe("error");
    expect(out.reason).not.toContain("\n");
    expect(out.reason).toContain("500");
  });

  it.each<[string, Script]>([
    ["limit", [init(), limitEvent()]],
    ["429", [init(), failed({ api_error_status: 429 })]],
    ["auth", [init("ANTHROPIC_API_KEY")]],
    ["401", [init(), failed({ api_error_status: 401 })]],
    ["result error", [init(), failed({ api_error_status: 500 })]],
    ["no result", [init()]],
    ["thrown", new Error("spawn failed")],
  ])("calls query exactly once on a %s (no retry)", async (_n, script) => {
    const { ask, calls } = setup([script, [init(), ok()]]);
    const out = await ask();
    expect(out.kind).not.toBe("complete");
    expect(calls).toHaveLength(1);
  });

  it("returns stopped with the partial text when the signal aborts, and aborts the child", async () => {
    const { agent, calls } = setup([
      async function* (o) {
        yield init();
        yield delta("Częś");
        await new Promise<void>((resolve) => o.abortController.signal.addEventListener("abort", () => resolve()));
        throw Object.assign(new Error("aborted"), { name: "AbortError" });
      },
    ]);
    const ac = new AbortController();
    const p = agent({ systemPrompt: "S", prompt: "P", signal: ac.signal, onDelta: () => {} });
    await new Promise((r) => setTimeout(r, 5));
    ac.abort();
    expect(await p).toMatchObject({ kind: "stopped", text: "Częś" });
    expect(calls[0].options.abortController.signal.aborted).toBe(true);
  });

  it("passes exactly the five allowed env names to the child, never other secrets", async () => {
    const { ask, calls } = setup([[init(), ok()]], { ...ENV, SMTP_PASS: "secret", ANTHROPIC_API_KEY: "sk-x" });
    await ask();
    expect(Object.keys(calls[0].options.env as object).sort()).toEqual(FIVE);
  });
});

describe("createChatAgent cause words", () => {
  const exitError = (over: Record<string, unknown>) => Object.assign(new Error("Claude Code process exited: SECRET stderr a@b.pl"), over);
  it.each<[string, Script, string]>([
    ["complete", [init(), ok()], "none"],
    ["api key source", [init("ANTHROPIC_API_KEY")], "api_key_source"],
    ["rejected limit", [init(), limitEvent()], "rejected"],
    ["assistant rate_limit", [init(), { type: "assistant", error: "rate_limit" }, failed()], "rate_limit"],
    ["assistant rate_limit without a result", [init(), { type: "assistant", error: "rate_limit" }], "rate_limit"],
    ["429 status", [init(), failed({ api_error_status: 429 })], "status_429"],
    ["401 status", [init(), failed({ api_error_status: 401 })], "status_401"],
    ["500 status", [init(), failed({ api_error_status: 500 })], "status_500"],
    ["auth enum word", [init(), { type: "assistant", error: "authentication_failed" }, failed()], "authentication_failed"],
    ["overloaded enum word", [init(), { type: "assistant", error: "overloaded" }, failed({ api_error_status: 529 })], "overloaded"],
    ["not a valid enum word", [init(), { type: "assistant", error: "weird SECRET" }, failed()], "other"],
    ["no result", [init()], "no_result"],
    ["plain error", new Error("spawn failed"), "msg_spawn_failed"],
    ["plain error stops at a path", new Error("Query closed /SECRET/x a@b.pl"), "msg_query_closed"],
    ["plain error starting with a symbol", new Error("/SECRET path"), "query_failed"],
    ["exit code", exitError({ errorClass: "process_exited_nonzero", exitCode: 137 }), "exited_137"],
    ["signal", exitError({ errorClass: "process_killed_by_signal", signal: "SIGKILL" }), "signal_SIGKILL"],
    ["signal failing the pattern", exitError({ errorClass: "process_killed_by_signal", signal: "unknown" }), "class_process_killed_by_signal"],
    ["exit code not an integer", exitError({ errorClass: "process_exited_nonzero", exitCode: "137; rm" }), "class_process_exited_nonzero"],
    ["launch failed class", exitError({ errorClass: "executable_launch_failed" }), "class_executable_launch_failed"],
    ["initialize timeout class", exitError({ errorClass: "initialize_timeout" }), "class_initialize_timeout"],
    ["class failing the pattern", exitError({ errorClass: "Bad SECRET; x" }), "msg_claude_code_process_exited"],
    ["system error code", Object.assign(new Error("spawn /SECRET/claude E2BIG"), { code: "E2BIG" }), "code_E2BIG"],
    ["code failing the pattern", Object.assign(new Error("x"), { code: "nope SECRET" }), "msg_x"],
    ["module code", Object.assign(new Error("Cannot find module '/SECRET/sdk.mjs'"), { code: "ERR_MODULE_NOT_FOUND" }), "code_ERR_MODULE_NOT_FOUND"],
    ["error class name", new TypeError("SECRET is not a function"), "name_TypeError"],
  ])("%s", async (_n, script, cause) => {
    const out = await setup([script]).ask();
    expect(out.cause).toBe(cause);
    expect(JSON.stringify(out.cause)).not.toMatch(/SECRET|@/);
  });
  it("appends the last CLI stderr tag to a thrown cause, never the rest of the line", async () => {
    const q = (async function* (params: { options?: { stderr?: (d: string) => void } }) {
      params.options?.stderr?.("[claude-code:unrecognized_model] {\"model\":\"SECRET a@b.pl\"}\n");
      params.options?.stderr?.("plain SECRET line without a tag\n");
      throw Object.assign(new Error("Claude Code returned an error result: SECRET"), { errorClass: "error_result" });
    }) as unknown as Parameters<typeof createChatAgent>[0]["query"];
    const agent = createChatAgent({ query: q, claudeExecutable: null, env: ENV });
    const out = await agent({ systemPrompt: "S", prompt: "P", signal: new AbortController().signal, onDelta: () => {} });
    expect(out.cause).toBe("class_error_result/unrecognized_model");
    expect(out.cause).not.toMatch(/SECRET|@/);
  });
  it("stopped is none", async () => {
    const c = new AbortController();
    const q = fakeQuery([[init()]]);
    const agent = createChatAgent({ query: q.fake, claudeExecutable: null, env: ENV });
    c.abort();
    expect((await agent({ systemPrompt: "S", prompt: "P", signal: c.signal, onDelta: () => {} })).cause).toBe("none");
  });
});

describe("childEnv", () => {
  it("builds the five names from the portal env with tmpfs defaults", () => {
    const env = childEnv({ CLAUDE_CODE_OAUTH_TOKEN: "t", PATH: "/p", SMTP_PASS: "s", ANTHROPIC_API_KEY: "k" });
    expect(Object.keys(env).sort()).toEqual(FIVE);
    expect(env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC).toBe("1");
    expect(env.PATH).toBe("/p");
    expect(env.HOME).toMatch(/^\/tmp\//);
    expect(env.CLAUDE_CONFIG_DIR.startsWith(env.HOME)).toBe(true);
  });
  it("omits the token when there is none", () => {
    expect(childEnv({})).not.toHaveProperty("CLAUDE_CODE_OAUTH_TOKEN");
  });
});

describe("createChatAgent onPlan", () => {
  const windows = (status: string): Msg =>
    limitEvent({ status, rateLimitType: "five_hour", resetsAt: 1_800_000_000, unifiedWindows: { five_hour: { utilization: 0.4, resetsAt: 1_800_000_000, status }, seven_day: { utilization: 0.2, resetsAt: 1_800_500_000, status } } });
  const withPlan = (scripts: Script[], onPlan: (r: unknown[]) => void) => {
    const q = fakeQuery(scripts);
    const agent = createChatAgent({ query: q.fake, claudeExecutable: "/bin/claude", env: ENV, now: () => NOW });
    return () => agent({ systemPrompt: "SYS", prompt: "P", signal: new AbortController().signal, onDelta: () => {}, onPlan } as never);
  };

  it.each(["allowed", "allowed_warning", "rejected"])("hands both windows to onPlan on a %s event and keeps the outcome", async (status) => {
    const seen: unknown[][] = [];
    const out = await withPlan([[init(), windows(status), delta("a"), ok("a")]], (r) => void seen.push(r))();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject([{ window: "five_hour", utilization: 0.4 }, { window: "seven_day", utilization: 0.2 }]);
    if (status === "rejected") expect(out).toMatchObject({ kind: "limit", limitType: "five_hour" });
    else expect(out).toMatchObject({ kind: "complete", text: "a" });
  });

  it("hands an empty list and an unparsed count to onPlan for an event without usable windows", async () => {
    const seen: unknown[][] = [];
    const notes: unknown[] = [];
    const q = fakeQuery([[init(), limitEvent({ status: "allowed_warning", rateLimitType: "five_hour", resetsAt: 1 }), ok("a")]]);
    const agent = createChatAgent({ query: q.fake, claudeExecutable: "/bin/claude", env: ENV, now: () => NOW });
    await agent({ systemPrompt: "SYS", prompt: "P", signal: new AbortController().signal, onDelta: () => {}, onPlan: (r: unknown[], n: unknown) => (seen.push(r), notes.push(n)) } as never);
    expect(seen).toEqual([[]]);
    expect(notes).toEqual([{ unparsed: 1 }]);
  });

  it("does not call onPlan for an event of another window type", async () => {
    let n = 0;
    await withPlan([[init(), limitEvent({ status: "allowed_warning", rateLimitType: "overage", resetsAt: 1 }), ok("a")]], () => void (n += 1))();
    expect(n).toBe(0);
  });

  it("a throwing onPlan leaves the outcome and the remembered warning untouched", async () => {
    const out = await withPlan([[init(), windows("allowed_warning"), delta("a"), ok("a")]], () => {
      throw new Error("SQLITE_BUSY");
    })();
    expect(out).toMatchObject({ kind: "complete", text: "a", limitWarning: "five_hour" });
  });
});

describe("createChatAgent end of a successful result", () => {
  const assistant = (over: Msg = {}): Msg => ({ type: "assistant", ...over });
  const done = (over: Msg = {}): Msg => ({ type: "result", subtype: "success", is_error: false, result: "Cześć", stop_reason: "end_turn", ...over });

  it.each(["max_tokens", "model_context_window_exceeded", "refusal"])("a success with stop_reason %s is an error, never complete", async (reason) => {
    const { ask } = setup([[init(), delta("ucięte"), done({ stop_reason: reason })]]);
    expect(await ask()).toMatchObject({ kind: "error", cause: `stop_${reason}` });
  });

  it("a success after an assistant max_output_tokens error is an error with that cause", async () => {
    const { ask } = setup([[init(), delta("ucięte"), assistant({ error: "max_output_tokens" }), done()]]);
    expect(await ask()).toMatchObject({ kind: "error", cause: "max_output_tokens" });
  });

  it("a success with empty text is an error with cause empty", async () => {
    const { ask } = setup([[init(), done({ result: "" })]]);
    expect(await ask()).toMatchObject({ kind: "error", cause: "empty" });
  });

  it("an end_turn with text stays complete", async () => {
    const { ask } = setup([[init(), delta("Cześć"), assistant(), done()]]);
    expect(await ask()).toMatchObject({ kind: "complete", text: "Cześć", cause: "none" });
  });

  it("an assistant error followed by an error-free assistant message and a full success stays complete", async () => {
    const { ask } = setup([[init(), assistant({ error: "overloaded" }), assistant(), delta("Cześć"), done()]]);
    expect(await ask()).toMatchObject({ kind: "complete", text: "Cześć" });
  });

  it("a success after an assistant rate_limit is a limit", async () => {
    const { ask } = setup([[init(), delta("x"), assistant({ error: "rate_limit" }), done()]]);
    expect(await ask()).toMatchObject({ kind: "limit", cause: "rate_limit" });
  });

  it.each(["verification_required", "cloud_credential_error"])("a success after an assistant %s is auth", async (word) => {
    const { ask } = setup([[init(), delta("x"), assistant({ error: word }), done()]]);
    expect(await ask()).toMatchObject({ kind: "auth", cause: word });
  });

  it("records the failed end as an error_result row", async () => {
    const rows: { outcome: string }[] = [];
    const q = fakeQuery([[init(), delta("x"), done({ stop_reason: "max_tokens" })]]);
    const agent = createChatAgent({ query: q.fake, claudeExecutable: "/bin/claude", env: ENV, now: () => NOW });
    await agent({ systemPrompt: "S", prompt: "P", signal: new AbortController().signal, onDelta: () => {}, onUsage: (u: { outcome: string }) => void rows.push(u) } as never);
    expect(rows.map((r) => r.outcome)).toEqual(["error_result"]);
  });
});
