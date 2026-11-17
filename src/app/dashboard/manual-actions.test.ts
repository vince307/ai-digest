import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/core/manual/request", () => ({ requestManualRun: vi.fn() }));

import { requireSession } from "@/app/session";
import { requestManualRun } from "@/core/manual/request";
import { startManualRun } from "./manual-actions";

beforeEach(() => vi.resetAllMocks());

describe("startManualRun", () => {
  it("checks the session before anything else", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(startManualRun("fetch")).rejects.toThrow("NEXT_REDIRECT");
    expect(requestManualRun).not.toHaveBeenCalled();
  });

  it("passes a valid kind to the core operation and returns its result", async () => {
    vi.mocked(requireSession).mockResolvedValue({ name: "s", value: "t", secure: false });
    vi.mocked(requestManualRun).mockReturnValue({ ok: true, id: "1700000000-aa" });
    expect(await startManualRun("build-digest")).toEqual({ ok: true, id: "1700000000-aa" });
    expect(vi.mocked(requestManualRun).mock.calls[0]![1]).toBe("build-digest");
  });

  it("refuses any other kind without calling the core", async () => {
    vi.mocked(requireSession).mockResolvedValue({ name: "s", value: "t", secure: false });
    expect(await startManualRun("send")).toEqual({ ok: false, reason: "io" });
    expect(requestManualRun).not.toHaveBeenCalled();
  });
});
