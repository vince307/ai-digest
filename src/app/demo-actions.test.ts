import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./session", () => ({ requireDemo: vi.fn() }));
vi.mock("../core/demo/sample", () => ({ sendDemoSample: vi.fn() }));

import { sendDemoSample } from "../core/demo/sample";
import { demoSampleMessage } from "../lib/demo-sample";
import { sendDemoSampleAction } from "./demo-actions";
import { requireDemo } from "./session";

beforeEach(() => {
  vi.mocked(requireDemo).mockResolvedValue({
    role: "demo",
    cookie: { name: "ai_digest_demo", value: "tok", secure: false },
  });
});

describe("sendDemoSampleAction", () => {
  it("refuses before the sample runs when requireDemo redirects", async () => {
    vi.mocked(requireDemo).mockRejectedValue(new Error("NEXT_REDIRECT"));
    vi.mocked(sendDemoSample).mockClear();
    await expect(sendDemoSampleAction(null)).rejects.toThrow("NEXT_REDIRECT");
    expect(sendDemoSample).not.toHaveBeenCalled();
  });

  it("passes only the session token of the cookie", async () => {
    vi.mocked(sendDemoSample).mockResolvedValue({ result: "sent" });
    await sendDemoSampleAction(null);
    expect(vi.mocked(sendDemoSample).mock.calls.at(-1)?.[0]).toEqual({ env: process.env, sessionToken: "tok" });
  });

  it("asks to enter again only for an ended session; a server-side refusal is a failure", async () => {
    vi.mocked(sendDemoSample).mockResolvedValue({ result: "refused", reason: "session" });
    expect(await sendDemoSampleAction(null)).toEqual({ tone: "warning", code: "session" });
    for (const reason of ["config", "file", "compose"] as const) {
      vi.mocked(sendDemoSample).mockResolvedValue({ result: "refused", reason });
      expect(await sendDemoSampleAction(null)).toEqual({ tone: "error", code: "failed" });
    }
  });

  it("never invites a retry after an uncertain send (the slot is spent)", async () => {
    vi.mocked(sendDemoSample).mockResolvedValue({ result: "uncertain" });
    const state = await sendDemoSampleAction(null);
    expect(state).toEqual({ tone: "warning", code: "uncertain" });
    expect(demoSampleMessage(state!)).not.toMatch(/Spróbuj ponownie/);
  });
});
