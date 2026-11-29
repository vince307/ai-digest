"use server";

import { revalidatePath } from "next/cache";
import { removeSubscriber } from "../../core/newsletter/operations";
import { portalLog } from "../../core/portal/log";
import { isPromptKind, type PromptKind } from "../../core/settings/models";
import {
  resetPromptToDefault,
  resetRecipients,
  restorePromptVersion,
  savePromptVersion,
  setModel,
  setPool,
  setRecipients,
  type SettingsResult,
} from "../../core/settings/operations";
import { sendTestMail } from "../../core/settings/test-mail";
import { setFilters, type SetFiltersResult } from "../../core/sources/operations";
import { engineRoot } from "../../core/status/engine-root";
import { requireOwner } from "../session";
import type { RecipientsFormState, SettingsFormState, TestMailFormState } from "./types";

type Saved = "filters" | "model" | "prompt" | "restore" | "default" | "pool" | "recipients" | "recipients_default";

// Each action is the thin edge of the core: the session first (FR-015), then the same operation the CLI runs. One
// `portal: settings_save=<ok|refused|busy|failed> kind=<kind>[ reason=<word>]` line per call, fixed words only: never a
// prompt text, a value or an error message (a failure carries only `Name CODE`).
function journal(kind: Saved, word: string, reason?: string, error?: unknown, tail?: string): void {
  portalLog(`settings_save=${word}`, {
    detail: `kind=${kind}${reason ? ` reason=${reason}` : ""}`,
    ...(error !== undefined ? { error } : tail ? { tail } : {}),
    dedup: false,
  });
}

const field = (data: FormData, name: string): string => {
  const v = data?.get?.(name);
  return typeof v === "string" ? v : "";
};

function finish(kind: Saved, r: SettingsResult, ok: string): NonNullable<SettingsFormState> {
  if (r.result === "ok") {
    journal(kind, "ok");
    revalidatePath("/settings");
    return { tone: "ok", code: ok };
  }
  if (r.result === "refused") {
    journal(kind, "refused", r.reason);
    return { tone: "warning", code: r.reason };
  }
  journal(kind, "failed", undefined, undefined, r.cause);
  return { tone: "error", code: "failed" };
}

const integer = (text: string): number => (/^\d{1,9}$/.test(text.trim()) ? Number(text.trim()) : Number.NaN);

export async function saveFiltersAction(_prev: SettingsFormState, data: FormData): Promise<SettingsFormState> {
  await requireOwner();
  const root = engineRoot(process.env);
  if (root === null) {
    journal("filters", "failed", "unavailable");
    return { tone: "error", code: "unavailable" };
  }
  let r: SetFiltersResult;
  try {
    r = await setFilters(
      { root, env: process.env, fetch },
      { minDurationSec: integer(field(data, "minDurationSec")), maxAgeDays: integer(field(data, "maxAgeDays")) },
    );
  } catch (e) {
    journal("filters", "failed", undefined, e);
    return { tone: "error", code: "failed" };
  }
  switch (r.status) {
    case "ok":
      journal("filters", "ok");
      revalidatePath("/settings");
      return { tone: "ok", code: "filters_saved" };
    case "refused":
      journal("filters", "refused", r.reason);
      return { tone: "warning", code: r.reason };
    case "busy":
      journal("filters", "busy");
      return { tone: "error", code: "busy" };
    case "failed":
      journal("filters", "failed", undefined, r.error);
      return { tone: "error", code: "failed" };
  }
}

export async function setModelAction(_prev: SettingsFormState, data: FormData): Promise<SettingsFormState> {
  await requireOwner();
  return finish("model", setModel(process.env, field(data, "model")), "model_saved");
}

export async function savePoolAction(_prev: SettingsFormState, data: FormData): Promise<SettingsFormState> {
  await requireOwner();
  return finish(
    "pool",
    setPool(process.env, { thread: integer(field(data, "thread")), day: integer(field(data, "day")) }),
    "pool_saved",
  );
}

const kindOf = (data: FormData): PromptKind | null => {
  const k = field(data, "kind");
  return isPromptKind(k) ? k : null;
};

export async function savePromptAction(_prev: SettingsFormState, data: FormData): Promise<SettingsFormState> {
  await requireOwner();
  const kind = kindOf(data);
  if (kind === null) {
    journal("prompt", "refused", "invalid_input");
    return { tone: "warning", code: "invalid_input" };
  }
  // A form submit sends a textarea's line breaks as CRLF (HTML form encoding); the editor, the built-in prompts and the
  // engine all use LF, so the stored text would never equal the editor's again (visual gate 6.4).
  const text = field(data, "text").replace(/\r\n?/g, "\n");
  return finish("prompt", savePromptVersion(process.env, kind, text), "prompt_saved");
}

export async function restorePromptAction(_prev: SettingsFormState, data: FormData): Promise<SettingsFormState> {
  await requireOwner();
  const kind = kindOf(data);
  const id = Number(field(data, "versionId"));
  if (kind === null || !Number.isInteger(id) || id < 1) {
    journal("restore", "refused", "not_found");
    return { tone: "warning", code: "not_found" };
  }
  return finish("restore", restorePromptVersion(process.env, kind, id), "restored");
}

export async function resetPromptAction(_prev: SettingsFormState, data: FormData): Promise<SettingsFormState> {
  await requireOwner();
  const kind = kindOf(data);
  if (kind === null) {
    journal("default", "refused", "invalid_input");
    return { tone: "warning", code: "invalid_input" };
  }
  return finish("default", resetPromptToDefault(process.env, kind), "reset");
}

// The kind words of the two recipient saves are `recipients` and `recipients_default`; no address ever reaches a line.
export async function saveRecipientsAction(_prev: RecipientsFormState, data: FormData): Promise<RecipientsFormState> {
  await requireOwner();
  const text = field(data, "recipients");
  const r = setRecipients(process.env, text);
  const s = finish("recipients", r, "recipients_saved");
  const invalid = r.result === "refused" && "invalid" in r ? r.invalid : undefined;
  return { ...s, text, ...(invalid ? { invalid } : {}) };
}

export async function resetRecipientsAction(): Promise<RecipientsFormState> {
  await requireOwner();
  const s = finish("recipients_default", resetRecipients(process.env), "recipients_default");
  return { ...s, text: "" };
}

/** The portal's test mail: only the stored list counts (`fallback: "none"`, the portal never reads `MAIL_TO`). */
export async function sendTestMailAction(): Promise<TestMailFormState> {
  await requireOwner();
  let r: Awaited<ReturnType<typeof sendTestMail>>;
  try {
    r = await sendTestMail(process.env, { fallback: "none", source: "portal" });
  } catch (e) {
    portalLog("test_mail=failed", { error: e, dedup: false });
    return { tone: "error", code: "failed" };
  }
  const parts = [`recipients=${r.count}`];
  if ("reason" in r) parts.push(`reason=${r.reason}`);
  if (r.result === "partial") parts.push(`accepted=${r.accepted} rejected=${r.rejected.length}`);
  if ((r.result === "failed" || r.result === "uncertain") && r.smtp) parts.push(`smtp=${r.smtp}`);
  if (r.result === "refused" && r.reason === "smtp_config") parts.push(`missing=${r.missing.join(",")}`);
  const fault =
    r.result === "failed" || r.result === "uncertain" || (r.result === "refused" && r.reason === "store")
      ? r.fault
      : undefined;
  portalLog(`test_mail=${r.result}`, {
    detail: parts.join(" "),
    ...(fault === undefined ? {} : { error: fault }),
    dedup: false,
  });
  switch (r.result) {
    case "sent":
      return { tone: "ok", code: "sent" };
    case "partial":
      return { tone: "warning", code: "partial", rejected: r.rejected };
    case "refused":
      return { tone: "warning", code: r.reason };
    case "cap":
    case "busy":
      return { tone: "warning", code: r.result };
    case "failed":
    case "uncertain":
      return { tone: "error", code: r.result };
  }
}

/**
 * The owner's removal of one subscriber by the typed address, through the CLI's operation. One
 * `portal: newsletter_admin=remove result=<ok|not_found|invalid|busy|failed>` line: fixed words, never the address.
 */
export async function removeSubscriberAction(_prev: SettingsFormState, data: FormData): Promise<SettingsFormState> {
  await requireOwner();
  const result = removeSubscriber(process.env, field(data, "address"));
  portalLog("newsletter_admin=remove", { detail: `result=${result}`, dedup: false });
  if (result === "ok") {
    revalidatePath("/settings");
    return { tone: "ok", code: "subscriber_removed" };
  }
  return { tone: result === "failed" ? "error" : "warning", code: result };
}
