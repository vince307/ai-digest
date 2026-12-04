import { beforeEach, describe, expect, it, vi } from "vitest";

const { set, redirect, confirm, requestOwner, requestGuest, after } = vi.hoisted(() => ({
  set: vi.fn(),
  redirect: vi.fn((to: string) => {
    throw new Error(`REDIRECT ${to}`);
  }),
  confirm: vi.fn(),
  requestOwner: vi.fn(async () => "sent"),
  requestGuest: vi.fn(async () => ({ result: "sent", role: "guest" })),
  after: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/server", () => ({ after }));
vi.mock("../../core/portal/login", async (orig) => ({
  ...(await orig<typeof import("../../core/portal/login")>()),
  confirmLoginLink: confirm,
  requestLoginLink: requestOwner,
  requestLinkForAddress: requestGuest,
}));

import { confirmLogin, requestLink } from "./actions";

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

describe("confirmLogin", () => {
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

  it("a guest confirm sets the guest cookie with today's attributes, never the owner cookie, and redirects", async () => {
    confirm.mockReturnValue({ ok: true, role: "guest", sessionToken: "GUESTTOK", maxAgeSeconds: 2592000 });
    await expect(confirmLogin(null, form({ token: "t", next: "/items" }))).rejects.toThrow("REDIRECT /items");
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith("__Host-ai_digest_guest", "GUESTTOK", {
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 2592000,
    });
  });

  it("a guest confirm without next goes to the item list; an owner one still goes to /", async () => {
    confirm.mockReturnValue({ ok: true, role: "guest", sessionToken: "GUESTTOK", maxAgeSeconds: 2592000 });
    await expect(confirmLogin(null, form({ token: "t" }))).rejects.toThrow("REDIRECT /items");
    confirm.mockReturnValue({ ok: true, role: "owner", sessionToken: "OWNERTOK", maxAgeSeconds: 2592000 });
    await expect(confirmLogin(null, form({ token: "t" }))).rejects.toThrow(/REDIRECT \/$/);
  });

  it("a demo confirm sets the demo cookie for 7 days, never another cookie, and lands on the dashboard (or its next path)", async () => {
    confirm.mockReturnValue({ ok: true, role: "demo", sessionToken: "DEMOTOK", maxAgeSeconds: 604800 });
    await expect(confirmLogin(null, form({ token: "t" }))).rejects.toThrow(/REDIRECT \/$/);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith("__Host-ai_digest_demo", "DEMOTOK", {
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
      maxAge: 604800,
    });
  });

  it("a failed confirm passes its reason through", async () => {
    confirm.mockReturnValue({ ok: false, reason: "busy" });
    await expect(confirmLogin(null, form({ token: "t" }))).resolves.toEqual({ reason: "busy" });
    expect(set).not.toHaveBeenCalled();
  });
});

describe("requestLink: the owner door and the guest door", () => {
  it.each([
    ["an absent field", {}],
    ["an empty field", { address: "" }],
    ["a whitespace-only field", { address: "   \t " }],
  ])("%s calls today's requestLoginLink once and returns its result", async (_n, extra) => {
    requestOwner.mockResolvedValueOnce("throttled");
    await expect(requestLink(null, form({ next: "/items", ...extra }))).resolves.toEqual({ result: "throttled" });
    expect(requestOwner).toHaveBeenCalledTimes(1);
    expect(requestOwner).toHaveBeenCalledWith(process.env, { next: "/items" });
    expect(requestGuest).not.toHaveBeenCalled();
    expect(after).not.toHaveBeenCalled();
  });

  it("a typed address answers sent at once and schedules the work in after() without awaiting it", async () => {
    let finish!: () => void;
    requestGuest.mockImplementationOnce(
      () => new Promise((r) => (finish = () => r({ result: "sent", role: "guest" }))),
    );
    await expect(requestLink(null, form({ next: "/items", address: " Guest@Example.test " }))).resolves.toEqual({
      result: "sent",
    });
    expect(requestOwner).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledTimes(1);
    expect(requestGuest).not.toHaveBeenCalled(); // runs only when after() runs the callback
    const work = after.mock.calls[0]![0] as () => Promise<unknown>;
    const running = work();
    expect(requestGuest).toHaveBeenCalledWith(process.env, { next: "/items", address: " Guest@Example.test " });
    finish();
    await running;
  });
});
