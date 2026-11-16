import type { query } from "@anthropic-ai/claude-agent-sdk";
import { isAbsolute, relative, resolve } from "node:path";
import { engineRoot } from "../status/engine-root";
import { createE2eQuery } from "./e2e-query";

type Env = Record<string, string | undefined>;
export type QuerySource = { query: typeof query; mode: "sdk" | "fake" };
export interface QuerySourceDeps {
  /** Loads the SDK; tests replace it. */
  loadSdk?: () => Promise<{ query: typeof query }>;
  log?: (line: string) => void;
  /** Chunk delay of the E2E fake (150 ms by default). */
  delayMs?: number;
}

let refusedLogged = false;

/** Forgets that the refusal was logged (tests). */
export function resetQuerySourceLog(): void {
  refusedLogged = false;
}

/**
 * The E2E fake is accepted only with `AI_DIGEST_CHAT_FAKE=1`, `AI_DIGEST_E2E_DIR` set and the engine root strictly
 * inside that directory (absolute paths, no `..` escape). This is the production guard of the fake.
 */
export function fakeAccepted(env: Env): boolean {
  if (env.AI_DIGEST_CHAT_FAKE !== "1") return false;
  const dir = env.AI_DIGEST_E2E_DIR?.trim();
  const root = engineRoot(env);
  if (!dir || root === null || !isAbsolute(dir) || !isAbsolute(root)) return false;
  const rel = relative(resolve(dir), resolve(root));
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}

/** A `query` that imports the SDK on first use, so a build or a test that never chats never loads it. */
function lazySdkQuery(loadSdk: () => Promise<{ query: typeof query }>): typeof query {
  const lazy = (params: Parameters<typeof query>[0]) =>
    (async function* () {
      const sdk = await loadSdk();
      yield* sdk.query(params);
    })();
  return lazy as unknown as typeof query;
}

/**
 * The `query` the chat uses: the scripted fake under the guard, else the SDK when a token is set, else null.
 * A fake requested but refused logs `portal: chat_fake=refused` once per process and falls back to the real rules.
 */
export function chatQueryFor(env: Env, deps: QuerySourceDeps = {}): QuerySource | null {
  if (fakeAccepted(env)) return { query: createE2eQuery({ delayMs: deps.delayMs }), mode: "fake" };
  if (env.AI_DIGEST_CHAT_FAKE !== undefined && !refusedLogged) {
    refusedLogged = true;
    (deps.log ?? ((l: string) => console.error(l)))("portal: chat_fake=refused");
  }
  if (!env.CLAUDE_CODE_OAUTH_TOKEN?.trim()) return null;
  return { query: lazySdkQuery(deps.loadSdk ?? (() => import("@anthropic-ai/claude-agent-sdk"))), mode: "sdk" };
}
