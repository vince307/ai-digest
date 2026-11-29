import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/session", () => ({ requireOwner: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/core/settings/test-mail", async (orig) => {
  const actual = await orig<typeof import("@/core/settings/test-mail")>();
  return { ...actual, sendTestMail: vi.fn(actual.sendTestMail) };
});

import { requireOwner } from "@/app/session";
import { sendTestMail } from "@/core/settings/test-mail";
import { closeNewsletterDbs, newsletterDbPath, openNewsletterWriter, recordSignup } from "@/core/db/newsletter";
import { closeSettingsDbs, readSettingsState } from "@/core/db/settings";
import { settingsProps } from "./settings-props";
import { resetPortalLog } from "@/core/portal/log";
import { revalidatePath } from "next/cache";
import {
  removeSubscriberAction,
  resetPromptAction,
  resetRecipientsAction,
  restorePromptAction,
  saveRecipientsAction,
  sendTestMailAction,
  saveFiltersAction,
  savePoolAction,
  savePromptAction,
  setModelAction,
} from "./actions";

const SOURCES = `youtube:
  - handle: "@a"
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
let root: string;
let logs: string[];
let errorSpy: ReturnType<typeof vi.spyOn>;
const saved = { ...process.env };
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};
const state = () => {
  const s = readSettingsState({ AI_DIGEST_ROOT: root });
  if (s.state !== "ok") throw new Error(s.state);
  return s;
};

beforeEach(() => {
  vi.clearAllMocks();
  resetPortalLog();
  root = mkdtempSync(join(tmpdir(), "settings-actions-"));
  mkdirSync(join(root, "data"));
  writeFileSync(join(root, "sources.yaml"), SOURCES);
  process.env.AI_DIGEST_ROOT = root;
  delete process.env.AI_DIGEST_ENGINE_ROOT;
  vi.mocked(requireOwner).mockResolvedValue({ name: "s", value: "t", secure: false });
  logs = [];
  errorSpy = vi.spyOn(console, "error").mockImplementation((l: string) => void logs.push(String(l)));
});
afterEach(() => {
  errorSpy.mockRestore();
  closeSettingsDbs();
  process.env = { ...saved };
  rmSync(root, { recursive: true, force: true });
});

describe("settings actions", () => {
  it("every action refuses a guest or a visitor before it does anything", async () => {
    vi.mocked(requireOwner).mockRejectedValue(new Error("NEXT_REDIRECT"));
    const calls = [
      saveFiltersAction(null, form({ minDurationSec: "100", maxAgeDays: "5" })),
      setModelAction(null, form({ model: "claude-opus-5-5" })),
      savePromptAction(null, form({ kind: "summarise", text: "x" })),
      restorePromptAction(null, form({ kind: "summarise", versionId: "1" })),
      resetPromptAction(null, form({ kind: "summarise" })),
      savePoolAction(null, form({ thread: "50000", day: "400000" })),
      saveRecipientsAction(null, form({ recipients: "a@example.invalid" })),
      resetRecipientsAction(),
      sendTestMailAction(),
      removeSubscriberAction(null, form({ address: "zzsub-1@reader.invalid" })),
    ];
    for (const c of calls) await expect(c).rejects.toThrow("NEXT_REDIRECT");
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
    expect(existsSync(join(root, "data", "sources.yaml"))).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(sendTestMail).not.toHaveBeenCalled();
    expect(logs).toEqual([]);
  });

  it("savePromptAction stores the version, journals one fixed line, never the text, and revalidates", async () => {
    const secret = "TAJNY-PROMPT-123";
    const r = await savePromptAction(null, form({ kind: "summarise", text: secret }));
    expect(r).toEqual({ tone: "ok", code: "prompt_saved" });
    expect(state().versions.summarise[0]!.text).toBe(secret);
    expect(logs).toEqual(["portal: settings_save=ok kind=prompt"]);
    expect(logs.join("\n")).not.toContain(secret);
    expect(revalidatePath).toHaveBeenCalledWith("/settings");
  });

  it("savePromptAction stores the form's CRLF line breaks as LF, the editor's and the engine's line ending", async () => {
    expect(await savePromptAction(null, form({ kind: "summarise", text: "Linia 1\r\nLinia 2\rLinia 3\n" }))).toEqual({
      tone: "ok",
      code: "prompt_saved",
    });
    expect(state().versions.summarise[0]!.text).toBe("Linia 1\nLinia 2\nLinia 3\n");
  });

  it("a refused prompt answers a reason word, journals it and writes nothing", async () => {
    expect(await savePromptAction(null, form({ kind: "summarise", text: "   " }))).toEqual({
      tone: "warning",
      code: "empty",
    });
    expect(await savePromptAction(null, form({ kind: "nope", text: "x" }))).toEqual({
      tone: "warning",
      code: "invalid_input",
    });
    expect(logs).toEqual([
      "portal: settings_save=refused kind=prompt reason=empty",
      "portal: settings_save=refused kind=prompt reason=invalid_input",
    ]);
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("restore copies the clicked version forward; reset returns to the default", async () => {
    await savePromptAction(null, form({ kind: "summarise", text: "A" }));
    await savePromptAction(null, form({ kind: "summarise", text: "B" }));
    const first = state().versions.summarise.at(-1)!;
    expect(first.text).toBe("A");
    expect(await restorePromptAction(null, form({ kind: "summarise", versionId: String(first.id) }))).toEqual({
      tone: "ok",
      code: "restored",
    });
    const s = state();
    expect(s.versions.summarise.find((v) => v.id === s.active.summarise)).toMatchObject({
      text: "A",
      origin: "restore",
      restoredFrom: first.id,
    });
    expect(await restorePromptAction(null, form({ kind: "summarise", versionId: "9999" }))).toEqual({
      tone: "warning",
      code: "not_found",
    });
    expect(await resetPromptAction(null, form({ kind: "summarise" }))).toEqual({ tone: "ok", code: "reset" });
    expect(state().active.summarise).toBe("default");
    expect(logs.at(-1)).toBe("portal: settings_save=ok kind=default");
  });

  it("setModelAction accepts a listed model and refuses any other", async () => {
    expect(await setModelAction(null, form({ model: "claude-opus-5-5" }))).toEqual({ tone: "ok", code: "model_saved" });
    expect(state().model).toBe("claude-opus-5-5");
    expect(await setModelAction(null, form({ model: "gpt-4" }))).toEqual({ tone: "warning", code: "unknown_model" });
    expect(logs).toEqual([
      "portal: settings_save=ok kind=model",
      "portal: settings_save=refused kind=model reason=unknown_model",
    ]);
  });

  it("saveFiltersAction writes the data store only; a value out of range is refused and writes nothing", async () => {
    expect(await saveFiltersAction(null, form({ minDurationSec: "9999", maxAgeDays: "5" }))).toEqual({
      tone: "warning",
      code: "out_of_range",
    });
    expect(await saveFiltersAction(null, form({ minDurationSec: "abc", maxAgeDays: "5" }))).toEqual({
      tone: "warning",
      code: "invalid_input",
    });
    expect(existsSync(join(root, "data", "sources.yaml"))).toBe(false);
    expect(await saveFiltersAction(null, form({ minDurationSec: "300", maxAgeDays: "7" }))).toEqual({
      tone: "ok",
      code: "filters_saved",
    });
    const written = readFileSync(join(root, "data", "sources.yaml"), "utf8");
    expect(written).toContain("min_duration_sec: 300");
    expect(written).toContain("max_age_days: 7");
    expect(readFileSync(join(root, "sources.yaml"), "utf8")).toBe(SOURCES);
    expect(logs).toEqual([
      "portal: settings_save=refused kind=filters reason=out_of_range",
      "portal: settings_save=refused kind=filters reason=invalid_input",
      "portal: settings_save=ok kind=filters",
    ]);
  });
});

describe("savePoolAction", () => {
  it("stores both sizes, journals one fixed line and revalidates", async () => {
    const r = await savePoolAction(null, form({ thread: "50000", day: "400000" }));
    expect(r).toEqual({ tone: "ok", code: "pool_saved" });
    expect(logs).toEqual(["portal: settings_save=ok kind=pool"]);
    expect(revalidatePath).toHaveBeenCalledWith("/settings");
    expect(readFileSync(join(root, "data", "settings.db")).length).toBeGreaterThan(0);
  });

  it("refuses a non-number and an out-of-range or inverted pair before any write", async () => {
    expect(await savePoolAction(null, form({ thread: "abc", day: "400000" }))).toEqual({
      tone: "warning",
      code: "invalid_input",
    });
    expect(await savePoolAction(null, form({ thread: "5", day: "400000" }))).toEqual({
      tone: "warning",
      code: "out_of_range",
    });
    expect(await savePoolAction(null, form({ thread: "500000", day: "400000" }))).toEqual({
      tone: "warning",
      code: "out_of_range",
    });
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
    expect(logs).toEqual([
      "portal: settings_save=refused kind=pool reason=invalid_input",
      "portal: settings_save=refused kind=pool reason=out_of_range",
      "portal: settings_save=refused kind=pool reason=out_of_range",
    ]);
  });
});

const A = "zzrecipient-a@reader.invalid";
const B = "zzrecipient-b@reader.invalid";
const SECRET_TO = "zzserver-default@reader.invalid";

describe("recipients actions", () => {
  it("saveRecipientsAction stores the normalised list, journals no address and revalidates", async () => {
    const r = await saveRecipientsAction(null, form({ recipients: `${A.toUpperCase()}; ${B}` }));
    expect(r).toMatchObject({ tone: "ok", code: "recipients_saved" });
    expect(logs).toEqual(["portal: settings_save=ok kind=recipients"]);
    expect(revalidatePath).toHaveBeenCalledWith("/settings");
    expect(settingsProps(process.env).recipients).toMatchObject({ source: "data", text: `${A},${B}`, count: 2 });
  });

  it("a refusal keeps the typed text and returns the invalid addresses, writes nothing", async () => {
    const typed = `${A}, not-an-address`;
    const r = await saveRecipientsAction(null, form({ recipients: typed }));
    expect(r).toEqual({ tone: "warning", code: "invalid", text: typed, invalid: ["not-an-address"] });
    expect(await saveRecipientsAction(null, form({ recipients: "  " }))).toMatchObject({ code: "empty", text: "  " });
    expect(existsSync(join(root, "data", "settings.db"))).toBe(false);
    expect(logs).toEqual([
      "portal: settings_save=refused kind=recipients reason=invalid",
      "portal: settings_save=refused kind=recipients reason=empty",
    ]);
    expect(logs.join("\n")).not.toContain("@");
  });

  it("an identical list is refused as unchanged; reset returns to the server default and is idempotent", async () => {
    await saveRecipientsAction(null, form({ recipients: A }));
    expect(await saveRecipientsAction(null, form({ recipients: A }))).toMatchObject({ code: "unchanged" });
    expect(await resetRecipientsAction()).toEqual({ tone: "ok", code: "recipients_default", text: "" });
    expect(await resetRecipientsAction()).toMatchObject({ tone: "ok", code: "recipients_default" });
    expect(settingsProps(process.env).recipients).toMatchObject({ source: "server", text: "" });
    expect(logs.at(-1)).toBe("portal: settings_save=ok kind=recipients_default");
  });
});

describe("sendTestMailAction", () => {
  it("never falls back to MAIL_TO: with no stored list it refuses no_list even though the server has an address", async () => {
    process.env.MAIL_TO = SECRET_TO;
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1";
    process.env.SMTP_USER = "u";
    process.env.SMTP_PASS = "p";
    process.env.MAIL_FROM = "zzfrom@sender.invalid";
    expect(await sendTestMailAction()).toEqual({ tone: "warning", code: "no_list" });
    expect(sendTestMail).toHaveBeenCalledWith(process.env, { fallback: "none", source: "portal" });
    expect(logs).toEqual(["portal: test_mail=refused recipients=0 reason=no_list"]);
    expect(logs.join("\n")).not.toContain(SECRET_TO);
  });

  it("maps every result to a fixed word and journals counts only", async () => {
    const mocked = vi.mocked(sendTestMail);
    const base = { count: 2, source: "data" } as const;
    const cases = [
      [{ result: "sent", ...base }, { tone: "ok", code: "sent" }, "test_mail=sent recipients=2"],
      [
        { result: "partial", accepted: 1, rejected: [B], ...base },
        { tone: "warning", code: "partial", rejected: [B] },
        "test_mail=partial recipients=2 accepted=1 rejected=1",
      ],
      [
        { result: "failed", smtp: "550", ...base },
        { tone: "error", code: "failed" },
        "test_mail=failed recipients=2 smtp=550",
      ],
      [{ result: "uncertain", ...base }, { tone: "error", code: "uncertain" }, "test_mail=uncertain recipients=2"],
      [{ result: "cap", ...base }, { tone: "warning", code: "cap" }, "test_mail=cap recipients=2"],
      [{ result: "busy", ...base }, { tone: "warning", code: "busy" }, "test_mail=busy recipients=2"],
      [
        { result: "refused", reason: "smtp_config", missing: ["SMTP_HOST"], ...base },
        { tone: "warning", code: "smtp_config" },
        "test_mail=refused recipients=2 reason=smtp_config missing=SMTP_HOST",
      ],
      [
        { result: "refused", reason: "store", ...base },
        { tone: "warning", code: "store" },
        "test_mail=refused recipients=2 reason=store",
      ],
    ] as const;
    for (const [result, state, line] of cases) {
      logs.length = 0;
      mocked.mockResolvedValueOnce(result as never);
      expect(await sendTestMailAction()).toEqual(state);
      expect(logs).toEqual([`portal: ${line}`]);
      expect(logs.join("\n")).not.toContain("@");
    }
  });

  it("failure causes reach the line as name and code only; missing names only", async () => {
    const mocked = vi.mocked(sendTestMail);
    const base = { count: 2, source: "data" } as const;
    const boom = Object.assign(new Error(`down ${B} /srv/x`), { code: "ETIMEDOUT" });
    mocked.mockResolvedValueOnce({ result: "uncertain", fault: boom, ...base } as never);
    mocked.mockResolvedValueOnce({
      result: "refused",
      reason: "store",
      fault: Object.assign(new Error("m"), { code: "SQLITE_CORRUPT" }),
      ...base,
    } as never);
    mocked.mockResolvedValueOnce({
      result: "refused",
      reason: "smtp_config",
      missing: ["SMTP_HOST", "SMTP_PASS"],
      ...base,
    } as never);
    const lines: string[] = [];
    for (let i = 0; i < 3; i++) {
      logs.length = 0;
      await sendTestMailAction();
      lines.push(...logs);
    }
    expect(lines).toEqual([
      "portal: test_mail=uncertain recipients=2 | Error ETIMEDOUT",
      "portal: test_mail=refused recipients=2 reason=store | Error SQLITE_CORRUPT",
      "portal: test_mail=refused recipients=2 reason=smtp_config missing=SMTP_HOST,SMTP_PASS",
    ]);
    expect(lines.join("\n")).not.toMatch(/@|\/srv/);
  });

  it("a thrown error is a failed result with the error name only", async () => {
    vi.mocked(sendTestMail).mockRejectedValueOnce(new TypeError("boom zzsecret@reader.invalid"));
    expect(await sendTestMailAction()).toEqual({ tone: "error", code: "failed" });
    expect(logs).toEqual(["portal: test_mail=failed | TypeError"]);
    expect(logs.join("\n")).not.toContain("recipients=");
  });
});

describe("removeSubscriberAction", () => {
  const ADDR = "zzsub-1@reader.invalid";
  afterEach(() => closeNewsletterDbs());

  it("removes the typed address through the operation, journals fixed words only and revalidates", async () => {
    const db = openNewsletterWriter(process.env);
    recordSignup(db, ADDR, new Date());
    const r = await removeSubscriberAction(null, form({ address: ` ${ADDR.toUpperCase()} ` }));
    expect(r).toEqual({ tone: "ok", code: "subscriber_removed" });
    expect(logs).toEqual(["portal: newsletter_admin=remove result=ok"]);
    expect(revalidatePath).toHaveBeenCalledWith("/settings");
    expect(settingsProps(process.env).subscribers.pending).toBe(0);
  });

  it("answers not_found and invalid with a warning, creates no store, and never logs the address", async () => {
    expect(await removeSubscriberAction(null, form({ address: ADDR }))).toEqual({ tone: "warning", code: "not_found" });
    expect(await removeSubscriberAction(null, form({ address: "no-at-sign" }))).toEqual({
      tone: "warning",
      code: "invalid",
    });
    expect(existsSync(newsletterDbPath(process.env)!)).toBe(false);
    expect(logs).toEqual([
      "portal: newsletter_admin=remove result=not_found",
      "portal: newsletter_admin=remove result=invalid",
    ]);
    expect(logs.join("\n")).not.toContain("zzsub");
  });
});
