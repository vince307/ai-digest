import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/session", () => ({ requireSession: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/core/share/operations", () => ({
  sendShare: vi.fn(async () => ({ status: "sent", messageId: "m" })),
  saveShareDraft: vi.fn(() => ({ status: "saved" })),
  previewShare: vi.fn(() => ({ html: "<p>x</p>" })),
}));
vi.mock("@/core/status/items", () => ({
  readItem: vi.fn(() => ({
    state: "ok",
    item: { id: "yt-abc123", title: "Server title", url: "https://example.com/server" },
  })),
}));
vi.mock("@/core/db/share", () => ({
  readShare: vi.fn(() => ({ id: 5, itemId: "yt-abc123", language: "pl", status: "draft" })),
}));

import { requireSession } from "@/app/session";
import { readShare } from "@/core/db/share";
import { resetPortalLog } from "@/core/portal/log";
import { previewShare, saveShareDraft, sendShare } from "@/core/share/operations";
import { previewAction, saveDraftAction, sendAction } from "./actions";

const saved = process.env.AI_DIGEST_ROOT;
let root: string;
const ID = "yt-abc123";
const fields = { subject: "S", markdown: "M", recipientsText: "a@x.com" };

beforeEach(() => {
  vi.clearAllMocks();
  root = mkdtempSync(join(tmpdir(), "share-actions-"));
  process.env.AI_DIGEST_ROOT = root;
  vi.mocked(requireSession).mockResolvedValue({ name: "s", value: "t", secure: false });
});
afterEach(() => {
  if (saved === undefined) delete process.env.AI_DIGEST_ROOT;
  else process.env.AI_DIGEST_ROOT = saved;
  rmSync(root, { recursive: true, force: true });
});

describe("share actions", () => {
  it("refuse without a session before any operation runs", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(saveDraftAction(ID, 5, fields)).rejects.toThrow("NEXT_REDIRECT");
    await expect(previewAction(ID, 5, { subject: "S", markdown: "M" })).rejects.toThrow("NEXT_REDIRECT");
    await expect(sendAction(ID, 5, fields)).rejects.toThrow("NEXT_REDIRECT");
    expect(sendShare).not.toHaveBeenCalled();
    expect(saveShareDraft).not.toHaveBeenCalled();
    expect(previewShare).not.toHaveBeenCalled();
  });

  it("reads the source title and URL on the server, never from the request", async () => {
    await previewAction(ID, 5, {
      subject: "S",
      markdown: "M",
      source: { title: "Forged", url: "https://evil.example" },
    } as never);
    expect(previewShare).toHaveBeenCalledWith({
      subject: "S",
      markdown: "M",
      language: "pl",
      source: { title: "Server title", url: "https://example.com/server" },
    });
  });

  it("rejects a malformed item id and a malformed share id without calling the operation", async () => {
    expect(await sendAction("../x", 5, fields)).toEqual({ status: "not_found" });
    expect(await sendAction(ID, 1.5, fields)).toEqual({ status: "not_found" });
    expect(sendShare).not.toHaveBeenCalled();
  });

  it("passes the typed recipients and the explicit confirmation through to the operation", async () => {
    expect(await sendAction(ID, 5, { ...fields, confirmUncertain: true })).toEqual({ status: "sent", messageId: "m" });
    expect(sendShare).toHaveBeenCalledWith(expect.anything(), {
      itemId: ID,
      shareId: 5,
      subject: "S",
      markdown: "M",
      recipientsText: "a@x.com",
      confirmUncertain: true,
    });
  });

  describe("a broken store", () => {
    let lines: string[];
    let spy: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      resetPortalLog();
      lines = [];
      spy = vi.spyOn(console, "error").mockImplementation((l: string) => void lines.push(String(l)));
    });
    afterEach(() => spy.mockRestore());

    it("previewAction answers unavailable and logs one share_db line with the error name and code only", async () => {
      vi.mocked(readShare).mockImplementationOnce(() => {
        throw Object.assign(new Error("secret path /srv/x"), { code: "SQLITE_CORRUPT" });
      });
      expect(await previewAction(ID, 5, { subject: "S", markdown: "M" })).toEqual({ status: "unavailable" });
      expect(lines).toEqual(["portal: share_db=error | Error SQLITE_CORRUPT"]);
      expect(previewShare).not.toHaveBeenCalled();
    });

    it("sendAction answers unavailable when the operation throws, with one line and no message", async () => {
      vi.mocked(sendShare).mockRejectedValueOnce(new Error("secret path /srv/x"));
      expect(await sendAction(ID, 5, fields)).toEqual({ status: "unavailable" });
      expect(lines).toEqual(["portal: share_db=error | Error"]);
    });

    it("saveDraftAction passes an error result through and answers error when the operation throws", async () => {
      vi.mocked(saveShareDraft).mockReturnValueOnce({ status: "error" });
      expect(await saveDraftAction(ID, 5, fields)).toEqual({ status: "error" });
      vi.mocked(saveShareDraft).mockImplementationOnce(() => {
        throw new Error("secret");
      });
      expect(await saveDraftAction(ID, 5, fields)).toEqual({ status: "error" });
      expect(lines).toEqual(["portal: share_db=error | Error"]);
    });
  });
});
