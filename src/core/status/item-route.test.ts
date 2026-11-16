import { describe, expect, it, vi } from "vitest";
import { ITEM_MISSING_PATH, itemRouteDecision } from "./item-route";

describe("itemRouteDecision", () => {
  it("passes a valid id the store knows, asking the store once with the decoded id", () => {
    const exists = vi.fn(() => "yes" as const);
    expect(itemRouteDecision("/items/abc_123-X", exists)).toBe("pass");
    expect(exists).toHaveBeenCalledWith("abc_123-X");
  });

  it("is missing for an unknown id", () => {
    expect(itemRouteDecision("/items/doesNotExist1", () => "no")).toBe("missing");
  });

  it("is missing for a malformed id without asking the store", () => {
    const exists = vi.fn(() => "yes" as const);
    for (const p of ["/items/%2E%2E%2Fx", "/items/%E0%A4%A", "/items/a.b", "/items/" + "a".repeat(65)]) {
      expect(itemRouteDecision(p, exists)).toBe("missing");
    }
    expect(exists).not.toHaveBeenCalled();
  });

  it("treats the share page like the item page: unknown or malformed id is missing, a known one passes", () => {
    expect(itemRouteDecision("/items/doesNotExist1/share", () => "no")).toBe("missing");
    expect(itemRouteDecision("/items/doesNotExist1/share/", () => "no")).toBe("missing");
    expect(itemRouteDecision("/items/a.b/share", () => "yes")).toBe("missing");
    expect(itemRouteDecision("/items/abc/share", () => "yes")).toBe("pass");
    expect(itemRouteDecision("/items/abc/share", () => "unknown")).toBe("pass");
    expect(itemRouteDecision("/items/abc/share/extra", () => "no")).toBe("pass");
  });

  it("lets busy or unavailable reach the page", () => {
    expect(itemRouteDecision("/items/abc", () => "unknown")).toBe("pass");
  });

  it("leaves other paths and the rewrite target alone", () => {
    const exists = vi.fn(() => "no" as const);
    for (const p of ["/items", "/", "/items/abc/extra", "/login"]) expect(itemRouteDecision(p, exists)).toBe("pass");
    expect(exists).not.toHaveBeenCalled();
    expect(itemRouteDecision(ITEM_MISSING_PATH, exists)).toBe("pass");
  });
});
