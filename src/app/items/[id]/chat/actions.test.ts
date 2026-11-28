import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/session", () => ({ requireOwner: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/core/status/items", () => ({ itemExists: vi.fn(() => "yes") }));
vi.mock("@/core/chat/active-turn", () => ({ stopTurn: vi.fn(() => true) }));
vi.mock("@/core/chat/guards", () => ({ chatMode: vi.fn(() => ({ mode: "enabled", bin: "found" })) }));

import { requireOwner } from "@/app/session";
import { closeChatDbs, createThread, listThreads, readThread } from "@/core/db/chat";
import { stopTurn } from "@/core/chat/active-turn";
import { chatMode } from "@/core/chat/guards";
import { itemExists } from "@/core/status/items";
import { revalidatePath } from "next/cache";
import { createThreadAction, renameThreadAction, setPinnedAction, stopTurnAction } from "./actions";

let root: string;
const saved = process.env.AI_DIGEST_ROOT;
const ID = "yt-abc123";
const env = () => ({ AI_DIGEST_ROOT: root }) as Record<string, string>;

beforeEach(() => {
  vi.clearAllMocks();
  root = mkdtempSync(join(tmpdir(), "chat-actions-"));
  mkdirSync(join(root, "data"));
  process.env.AI_DIGEST_ROOT = root;
  vi.mocked(requireOwner).mockResolvedValue({ name: "s", value: "t", secure: false });
  vi.mocked(itemExists).mockReturnValue("yes");
  vi.mocked(chatMode).mockReturnValue({ mode: "enabled", bin: "found" });
});
afterEach(() => {
  closeChatDbs();
  if (saved === undefined) delete process.env.AI_DIGEST_ROOT;
  else process.env.AI_DIGEST_ROOT = saved;
  rmSync(root, { recursive: true, force: true });
});

describe("thread actions", () => {
  it("every action refuses a guest or a visitor before it does anything", async () => {
    const t = createThread(env(), ID, "Stary", new Date());
    vi.mocked(requireOwner).mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(createThreadAction(ID)).rejects.toThrow("NEXT_REDIRECT");
    await expect(renameThreadAction(ID, t, "Nowy")).rejects.toThrow("NEXT_REDIRECT");
    await expect(setPinnedAction(ID, t, true)).rejects.toThrow("NEXT_REDIRECT");
    await expect(stopTurnAction("turn-1")).rejects.toThrow("NEXT_REDIRECT");
    expect(listThreads(env(), ID).map((x) => [x.title, x.pinned])).toEqual([["Stary", false]]);
    expect(stopTurn).not.toHaveBeenCalled();
  });

  it("createThreadAction makes an empty thread titled „Nowy wątek” and revalidates the item page", async () => {
    const r = await createThreadAction(ID);
    expect(r.ok).toBe(true);
    expect(listThreads(env(), ID).map((x) => x.title)).toEqual(["Nowy wątek"]);
    expect(revalidatePath).toHaveBeenCalledWith(`/items/${ID}`);
  });

  it("createThreadAction answers not_found for an unknown item and creates nothing", async () => {
    vi.mocked(itemExists).mockReturnValue("no");
    expect(await createThreadAction(ID)).toEqual({ ok: false, reason: "not_found" });
    expect(listThreads(env(), ID)).toEqual([]);
  });

  it("createThreadAction refuses while chat is disabled and never creates chat.db (old backup scripts refuse it)", async () => {
    vi.mocked(chatMode).mockReturnValue({ mode: "disabled", reason: "no_token", bin: "found" });
    expect(await createThreadAction(ID)).toEqual({ ok: false, reason: "unavailable" });
    expect(existsSync(join(root, "data", "chat.db"))).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("renameThreadAction trims the title and keeps 1 to 80 characters", async () => {
    const t = createThread(env(), ID, "Stary", new Date());
    expect(await renameThreadAction(ID, t, "   Nowa nazwa  ")).toEqual({ ok: true, threadId: t });
    expect(readThread(env(), t, new Date())?.thread.title).toBe("Nowa nazwa");
    expect(await renameThreadAction(ID, t, "a".repeat(80))).toEqual({ ok: true, threadId: t });
    for (const bad of ["", "   ", "a".repeat(81)]) {
      expect(await renameThreadAction(ID, t, bad)).toEqual({ ok: false, reason: "invalid_title" });
    }
    expect(readThread(env(), t, new Date())?.thread.title).toBe("a".repeat(80));
  });

  it("answers not_found for an unknown thread (rename and pin)", async () => {
    expect(await renameThreadAction(ID, 999, "X")).toEqual({ ok: false, reason: "not_found" });
    expect(await setPinnedAction(ID, 999, true)).toEqual({ ok: false, reason: "not_found" });
  });

  it("rename and pin refuse a thread of another item and change nothing", async () => {
    const other = createThread(env(), "yt-other", "Cudzy", new Date());
    expect(await renameThreadAction(ID, other, "Przejęty")).toEqual({ ok: false, reason: "invalid" });
    expect(await setPinnedAction(ID, other, true)).toEqual({ ok: false, reason: "invalid" });
    expect(listThreads(env(), "yt-other").map((x) => [x.title, x.pinned])).toEqual([["Cudzy", false]]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("setPinnedAction pins and unpins", async () => {
    const t = createThread(env(), ID, "Wątek", new Date());
    expect(await setPinnedAction(ID, t, true)).toEqual({ ok: true, threadId: t });
    expect(readThread(env(), t, new Date())?.thread.pinned).toBe(true);
    await setPinnedAction(ID, t, false);
    expect(readThread(env(), t, new Date())?.thread.pinned).toBe(false);
  });

  it("stopTurnAction delegates to the core stop and reports whether a turn was running", async () => {
    expect(await stopTurnAction("turn-1")).toEqual({ ok: true });
    expect(stopTurn).toHaveBeenCalledWith("turn-1");
    vi.mocked(stopTurn).mockReturnValue(false);
    expect(await stopTurnAction("turn-2")).toEqual({ ok: false });
  });
});
