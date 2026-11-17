import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { PromptKind } from "./models";

export type { PromptKind };

const FILES: Record<PromptKind, string> = { summarise: "summarise.md", "summarise-post": "summarise-post.md" };

/**
 * The image default prompt text of a kind and the hash of its exact bytes (the same as `loadPrompt`, so a stored version
 * equal to the file traces to the same `prompt_sha256`). Read at call time, never at module load; imports only `node:`
 * modules, so a page graph may include it (it must not reach `summarise/input.ts`).
 */
export function imagePrompt(kind: PromptKind): { text: string; sha256: string } {
  const bytes = readFileSync(/*turbopackIgnore: true*/ join(dirname(fileURLToPath(import.meta.url)), "..", "prompts", FILES[kind]));
  return { text: bytes.toString("utf8"), sha256: createHash("sha256").update(bytes).digest("hex") };
}
