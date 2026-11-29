import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
const set = vi.fn();
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined), set })),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`REDIRECT ${to}`);
  }),
}));
vi.mock("../core/portal/login", () => ({ endSession: vi.fn(), endGuestSession: vi.fn(), sessionRole: vi.fn() }));

import { endGuestSession, endSession, sessionRole } from "../core/portal/login";
import { logout } from "./logout";

beforeEach(() => {
  jar.clear();
  set.mockReset();
  vi.mocked(endSession).mockReset();
  vi.mocked(endGuestSession).mockReset();
  vi.mocked(sessionRole).mockReset();
  vi.stubEnv("AI_DIGEST_ROOT", "/tmp/role-test-root");
  vi.stubEnv("PORTAL_PUBLIC_URL", "http://localhost:3000");
});

const cleared = (name: string) =>
  expect(set).toHaveBeenCalledWith(name, "", { httpOnly: true, sameSite: "lax", secure: false, path: "/", maxAge: 0 });

describe("logout", () => {
  it("ends and clears the guest cookie", async () => {
    jar.set("ai_digest_guest", "g");
    vi.mocked(sessionRole).mockReturnValue("guest");
    await expect(logout()).rejects.toThrow("REDIRECT /login");
    expect(endGuestSession).toHaveBeenCalledWith(process.env, "g");
    expect(endSession).not.toHaveBeenCalled();
    cleared("ai_digest_guest");
    expect(set).toHaveBeenCalledTimes(1);
  });

  it("ends and clears the owner cookie", async () => {
    jar.set("ai_digest_session", "o");
    vi.mocked(sessionRole).mockReturnValue("owner");
    await expect(logout()).rejects.toThrow("REDIRECT /login");
    expect(endSession).toHaveBeenCalledWith(process.env, "o");
    expect(endGuestSession).not.toHaveBeenCalled();
    cleared("ai_digest_session");
  });

  it("ends and clears both when the browser holds both", async () => {
    jar.set("ai_digest_session", "o");
    jar.set("ai_digest_guest", "g");
    vi.mocked(sessionRole).mockReturnValue("owner");
    await expect(logout()).rejects.toThrow("REDIRECT /login");
    expect(endSession).toHaveBeenCalledWith(process.env, "o");
    expect(endGuestSession).toHaveBeenCalledWith(process.env, "g");
    cleared("ai_digest_session");
    cleared("ai_digest_guest");
  });

  it("refuses a visitor before touching a store", async () => {
    vi.mocked(sessionRole).mockReturnValue(null);
    await expect(logout()).rejects.toThrow("REDIRECT /login");
    expect(endSession).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
  });
});
