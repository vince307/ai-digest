import { beforeEach, describe, expect, it, vi } from "vitest";

const { set, redirect, confirm } = vi.hoisted(() => ({
  set: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`REDIRECT ${to}`);
  }),
  confirm: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("../../core/portal/login", async (orig) => ({
  ...(await orig<typeof import("../../core/portal/login")>()),
  confirmLoginLink: confirm,
}));

import { confirmLogin } from "./actions";

const form = (entries: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AI_DIGEST_ROOT", "/tmp/x");
  vi.stubEnv("PORTAL_PUBLIC_URL", "https://portal.example.test");
});

describe("confirmLogin (phase 3: the guest cookie is Phase 5)", () => {
  it("an owner confirm sets the owner cookie exactly as before and redirects to next", async () => {
    confirm.mockReturnValue({ ok: true, role: "owner", sessionToken: "OWNERTOK", maxAgeSeconds: 2592000 });
    await expect(confirmLogin(null, form({ token: "t", next: "/items" }))).rejects.toThrow("REDIRECT /items");
    expect(set).toHaveBeenCalledWith("__Host-ai_digest_session", "OWNERTOK", {
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 2592000,
    });
  });

  it("a guest confirm answers invalid, sets no cookie and never puts the guest token in the owner cookie", async () => {
    confirm.mockReturnValue({ ok: true, role: "guest", sessionToken: "GUESTTOK", maxAgeSeconds: 2592000 });
    await expect(confirmLogin(null, form({ token: "t" }))).resolves.toEqual({ reason: "invalid" });
    expect(set).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("a failed confirm passes its reason through", async () => {
    confirm.mockReturnValue({ ok: false, reason: "busy" });
    await expect(confirmLogin(null, form({ token: "t" }))).resolves.toEqual({ reason: "busy" });
    expect(set).not.toHaveBeenCalled();
  });
});
