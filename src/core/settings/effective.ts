import { isBusyFault, readSettingsState, type SettingsState } from "../db/settings";
import { SUMMARY_MODEL } from "../summarise/agent";
import { imagePrompt } from "./defaults";
import { isSummaryModel, type PromptKind } from "./models";

export type SettingsStore = "ok" | "absent" | "too_new" | "unreadable";
export interface EffectivePrompt {
  text: string;
  sha256: string;
  source: "data" | "image";
}
export interface EffectiveSummariseConfig {
  prompt: EffectivePrompt;
  postPrompt: EffectivePrompt;
  model: string;
  modelSource: "data" | "image";
  store: SettingsStore;
  /** The store's own fault on `too_new|unreadable` (for the line's ` | Name CODE` tail); absent otherwise. */
  fault?: unknown;
}

type Env = Record<string, string | undefined>;

const BUSY_RETRIES = 2;

function isBusy(state: SettingsState): boolean {
  if (state.state !== "unreadable") return false;
  return isBusyFault(state.fault);
}

function promptOf(state: SettingsState, kind: PromptKind): EffectivePrompt {
  if (state.state === "ok") {
    const active = state.active[kind];
    const version = active === "default" ? undefined : state.versions[kind].find((v) => v.id === active);
    if (version) return { text: version.text, sha256: version.sha256, source: "data" };
  }
  return { ...imagePrompt(kind), source: "image" };
}

/**
 * The one engine read of the settings (once per `summarise` process). Any store fault (absent, newer, unreadable) gives
 * every image default; it never throws and never creates the file. The caller passes a fresh `{ AI_DIGEST_ROOT: root }`.
 */
export function effectiveSummariseConfig(
  env: Env,
  deps: { read?: (env: Env) => SettingsState } = {},
): EffectiveSummariseConfig {
  const read = deps.read ?? readSettingsState;
  let state = read(env);
  // A transient lock must not degrade the night's prompt and model: at most 2 extra reads, no sleep.
  for (let extra = 0; extra < BUSY_RETRIES && isBusy(state); extra++) state = read(env);
  const useStored = state.state === "ok" && isSummaryModel(state.model) && state.modelSource === "data";
  return {
    prompt: promptOf(state, "summarise"),
    postPrompt: promptOf(state, "summarise-post"),
    model: useStored && state.state === "ok" ? state.model : SUMMARY_MODEL,
    modelSource: useStored ? "data" : "image",
    store: state.state,
    ...(state.state === "too_new" || state.state === "unreadable" ? { fault: state.fault } : {}),
  };
}
