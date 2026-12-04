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

/** The digest recipients card. `text` is the stored list for the owner's own form (empty for `server`); `MAIL_TO` is never read here. */
export interface RecipientsView {
  state: "ok" | "unavailable";
  /** `data` = a list saved in the portal, `server` = the `MAIL_TO` of the server file is in force. */
  source: "data" | "server";
  text: string;
  count: number;
  max: number;
  testCap: number;
}

/** After the recipients form: the typed text and the refused addresses come back so the owner's input stays. */
export type RecipientsFormState = {
  tone: "ok" | "warning" | "error";
  code: string;
  text: string;
  invalid?: string[];
} | null;

/** After the test button: a fixed word; `rejected` only for a partial send, shown once, never stored or logged. */
export type TestMailFormState = {
  tone: "ok" | "warning" | "error";
  code: string;
  rejected?: string[];
} | null;

/** The newsletter card: counts only, never an address. `limit` is the confirmed-subscriber cap. */
export interface SubscribersView {
  state: "ok" | "unavailable";
  confirmed: number;
  pending: number;
  limit: number;
}

export interface SettingsPageView {
  filters: FiltersView;
  model: ModelView;
  prompts: PromptView[];
  pool: PoolView;
  recipients: RecipientsView;
  subscribers: SubscribersView;
}

/** The pool as a demo visitor sees it: today's use without its USD estimate (the type has no cost field). */
export type DemoPoolView = Omit<PoolView, "today"> & {
  today: { tokens: number; calls: number; unmeasured: number } | null;
};

/** The recipients card of the demo view: fixed example addresses only, never the stored list or a count of it (D11). */
export interface DemoRecipientsView {
  examples: readonly string[];
  max: number;
  testCap: number;
}

/**
 * One prompt as a demo visitor sees it: a description, the model, how many versions and when the last was saved. The
 * type has no `text`, no candidates and no version rows, so no prompt body can reach the serialised props (FR-031).
 */
export interface DemoPromptView {
  kind: PromptKindView;
  model: string;
  /** `default` = the built-in prompt is in force, `saved` = a version saved in the portal is. */
  source: "default" | "saved";
  versionCount: number;
  /** Warsaw date of the newest saved version, or null. */
  lastSavedAt: string | null;
  maxChars: number;
}

export interface DemoSettingsPageView {
  demo: true;
  filters: FiltersView;
  model: ModelView;
  prompts: DemoPromptView[];
  pool: DemoPoolView;
  recipients: DemoRecipientsView;
  subscribers: SubscribersView;
}
