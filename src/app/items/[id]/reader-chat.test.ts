import { describe, expect, it, vi } from "vitest";
import { chatForRole } from "./reader-chat";

describe("chatForRole", () => {
  it("a guest gets no chat and the builder (which reads the owner's threads) is never called", () => {
    const build = vi.fn(() => "PANE");
    expect(chatForRole("guest", build)).toBeNull();
    expect(build).not.toHaveBeenCalled();
  });

  it("the owner gets what the builder returns, once", () => {
    const build = vi.fn(() => "PANE");
    expect(chatForRole("owner", build)).toBe("PANE");
    expect(build).toHaveBeenCalledTimes(1);
  });
});
