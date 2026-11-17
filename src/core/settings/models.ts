export type PromptKind = "summarise" | "summarise-post";
export const PROMPT_KINDS: readonly PromptKind[] = ["summarise", "summarise-post"];

/** The closed list the owner may pick from (a free-text id would be a typo that fails every nightly call). */
export const SUMMARY_MODELS = ["claude-sonnet-5-5", "claude-opus-5-5"] as const;
/**
 * The image default. A literal, not an import of `summarise/agent.ts` (that module pulls the SDK adapter into every
 * graph that reads a model name); a test keeps it equal to `SUMMARY_MODEL`.
 */
export const DEFAULT_MODEL: string = "claude-sonnet-5-5";

export const isSummaryModel = (id: string): boolean => (SUMMARY_MODELS as readonly string[]).includes(id);
export const isPromptKind = (v: unknown): v is PromptKind => v === "summarise" || v === "summarise-post";
