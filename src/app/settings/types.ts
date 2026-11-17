// Serialisable shapes handed from the settings page (server) to its client leaves; no Date, no functions, nothing from the engine.

export type PromptKindView = "summarise" | "summarise-post";

/** What a settings form shows after an action: fixed words only, never the prompt text or an error message. */
export type SettingsFormState = { tone: "ok" | "warning" | "error"; code: string } | null;

export interface FiltersView {
  state: "ok" | "unavailable";
  minDurationSec: number;
  maxAgeDays: number;
  bounds: { minDurationSec: [number, number]; maxAgeDays: [number, number] };
}

export interface ModelView {
  state: "ok" | "unavailable";
  current: string;
  /** `data` = chosen in the portal, `image` = the built-in default. */
  source: "data" | "image";
  options: { id: string; isDefault: boolean }[];
}

export interface VersionView {
  id: number;
  /** Warsaw date and time of the save. */
  createdAt: string;
  origin: "save" | "restore";
  restoredFrom: number | null;
  active: boolean;
}

export interface PromptView {
  state: "ok" | "unavailable";
  kind: PromptKindView;
  /** The effective text: the active version, else the image default. */
  text: string;
  /** The active version id, or `default`. */
  activeId: number | "default";
  versions: VersionView[];
  maxChars: number;
  candidates: { id: string; title: string }[];
  /** The default model, preselected in the preview. */
  model: string;
  models: string[];
}

export interface PoolView {
  state: "ok" | "unavailable";
  thread: number;
  day: number;
  /** `data` = set in the portal, `default` = the built-in sizes. */
  source: "data" | "default";
  bounds: { thread: [number, number]; day: [number, number] };
  /** Today's chat, share and preview use (Warsaw day), or null when `usage.db` cannot be read. */
  today: { tokens: number; costUsd: number; calls: number; unmeasured: number } | null;
}

export interface SettingsPageView {
  filters: FiltersView;
  model: ModelView;
  prompts: PromptView[];
  pool: PoolView;
}
