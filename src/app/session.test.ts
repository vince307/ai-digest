import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: (n: string) => (jar.has(n) ? { value: jar.get(n) } : undefined) })),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((to: string) => {
    throw new Error(`REDIRECT ${to}`);
  }),
}));
vi.mock("../core/portal/login", () => ({ sessionRole: vi.fn() }));

import { sessionRole } from "../core/portal/login";
import { requireDemo, requireOwner, requireReader, requireViewer, routeSession, shellRole } from "./session";

const role = vi.mocked(sessionRole);

beforeEach(() => {
  jar.clear();
  role.mockReset();
  vi.stubEnv("AI_DIGEST_ROOT", "/tmp/role-test-root");
  vi.stubEnv("PORTAL_PUBLIC_URL", "http://localhost:3000");
});

describe("requireOwner", () => {
  it("returns the owner cookie for an owner session", async () => {
    jar.set("ai_digest_session", "tok");
    role.mockReturnValue("owner");
    expect(await requireOwner()).toEqual({ name: "ai_digest_session", value: "tok", secure: false });
    expect(role).toHaveBeenCalledWith(process.env, { owner: "tok", guest: undefined, demo: undefined });
  });

  it("sends a guest to /items and a visitor to /login", async () => {
    jar.set("ai_digest_guest", "g");
    role.mockReturnValue("guest");
    await expect(requireOwner()).rejects.toThrow("REDIRECT /items");
    jar.clear();
    role.mockReturnValue(null);
    await expect(requireOwner()).rejects.toThrow("REDIRECT /login");
  });
});

describe("the demo role", () => {
  it("requireOwner sends a demo session to /items", async () => {
    jar.set("ai_digest_demo", "d");
    role.mockReturnValue("demo");
    await expect(requireOwner()).rejects.toThrow("REDIRECT /items");
  });

  it("requireViewer passes owner and demo, sends a guest to /items and a visitor to /login", async () => {
    jar.set("ai_digest_session", "o");
    role.mockReturnValue("owner");
    expect(await requireViewer()).toMatchObject({ role: "owner" });
    jar.clear();
    jar.set("ai_digest_demo", "d");
    role.mockReturnValue("demo");
    expect(await requireViewer()).toEqual({
      role: "demo",
      cookie: { name: "ai_digest_demo", value: "d", secure: false },
    });
    role.mockReturnValue("guest");
    await expect(requireViewer()).rejects.toThrow("REDIRECT /items");
    role.mockReturnValue(null);
    await expect(requireViewer()).rejects.toThrow("REDIRECT /login");
  });

  it("requireDemo passes a demo session only", async () => {
    jar.set("ai_digest_demo", "d");
    role.mockReturnValue("demo");
    expect(await requireDemo()).toMatchObject({ role: "demo" });
    role.mockReturnValue("owner");
    await expect(requireDemo()).rejects.toThrow("REDIRECT /");
    role.mockReturnValue("guest");
    await expect(requireDemo()).rejects.toThrow("REDIRECT /items");
    role.mockReturnValue(null);
    await expect(requireDemo()).rejects.toThrow("REDIRECT /login");
  });

  it("requireReader answers the demo role with its cookie", async () => {
    jar.set("ai_digest_demo", "d");
    role.mockReturnValue("demo");
    expect(await requireReader()).toEqual({
      role: "demo",
      cookie: { name: "ai_digest_demo", value: "d", secure: false },
    });
  });

  it("routeSession: 403 for demo on an owner route, the session on a reader route", async () => {
    jar.set("ai_digest_demo", "d");
    role.mockReturnValue("demo");
    const refused = (await routeSession("owner")) as Response;
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: "forbidden" });
    expect(await routeSession("reader")).toMatchObject({ role: "demo" });
  });

  it("hands all three cookies to the one role lookup", async () => {
    jar.set("ai_digest_session", "o");
    jar.set("ai_digest_guest", "g");
    jar.set("ai_digest_demo", "d");
    role.mockReturnValue("owner");
    await requireReader();
    expect(role).toHaveBeenCalledWith(process.env, { owner: "o", guest: "g", demo: "d" });
  });
});

describe("requireReader", () => {
  it("answers the role and the cookie that proved it", async () => {
    jar.set("ai_digest_guest", "g");
    role.mockReturnValue("guest");
    expect(await requireReader()).toEqual({
      role: "guest",
      cookie: { name: "ai_digest_guest", value: "g", secure: false },
    });
    jar.set("ai_digest_session", "o");
    role.mockReturnValue("owner");
    expect(await requireReader()).toEqual({
      role: "owner",
      cookie: { name: "ai_digest_session", value: "o", secure: false },
    });
  });

  it("sends a visitor to /login", async () => {
    role.mockReturnValue(null);
    await expect(requireReader()).rejects.toThrow("REDIRECT /login");
  });
});

describe("routeSession", () => {
  it("answers 401 without a session and 403 for a guest on an owner route", async () => {
    role.mockReturnValue(null);
    const none = (await routeSession("owner")) as Response;
    expect(none.status).toBe(401);
    expect(await none.json()).toEqual({ error: "unauthorized" });
    role.mockReturnValue("guest");
    const guest = (await routeSession("owner")) as Response;
    expect(guest.status).toBe(403);
    expect(await guest.json()).toEqual({ error: "forbidden" });
    expect(guest.headers.get("cache-control")).toBe("no-store");
  });

  it("lets the owner through and a guest through a reader route", async () => {
    jar.set("ai_digest_session", "o");
    role.mockReturnValue("owner");
    expect(await routeSession("owner")).toMatchObject({ role: "owner" });
    jar.clear();
    jar.set("ai_digest_guest", "g");
    role.mockReturnValue("guest");
    expect(await routeSession("reader")).toMatchObject({ role: "guest" });
  });
});

describe("shellRole (the nav of a 404 screen)", () => {
  it("answers the session's role, and the reader set for a visitor or a fault", async () => {
    role.mockReturnValue("owner");
    expect(await shellRole()).toBe("owner");
    role.mockReturnValue("guest");
    expect(await shellRole()).toBe("guest");
    role.mockReturnValue(null);
    expect(await shellRole()).toBe("guest");
    role.mockImplementation(() => {
      throw new Error("boom");
    });
    expect(await shellRole()).toBe("guest");
  });
});
