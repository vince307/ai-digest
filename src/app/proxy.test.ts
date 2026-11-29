import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../core/portal/login", async (orig) => ({
  ...(await orig<typeof import("../core/portal/login")>()),
  sessionRole: vi.fn(),
}));
vi.mock("../core/status/items", () => ({ itemExists: vi.fn(() => "yes") }));

import { sessionRole } from "../core/portal/login";
import { proxy } from "../proxy";

const role = vi.mocked(sessionRole);

beforeEach(() => {
  role.mockReset();
  vi.stubEnv("AI_DIGEST_ROOT", "/tmp/proxy-test-root");
  vi.stubEnv("PORTAL_PUBLIC_URL", "http://localhost:3000");
});

const call = (path: string, init: { method?: string; cookie?: string } = {}) =>
  proxy(
    new NextRequest(`http://localhost:3000${path}`, {
      method: init.method ?? "GET",
      headers: init.cookie ? { cookie: init.cookie } : {},
    }),
  );
const location = (r: Response) => new URL(r.headers.get("location") ?? "http://x/", "http://localhost:3000").pathname;
const GUEST = "ai_digest_guest=g";
const OWNER = "ai_digest_session=o";

describe("a signed-in guest", () => {
  // The lookup answers `guest` only when the guest cookie value reaches it, so a proxy that drops the cookie fails the rows.
  beforeEach(() => {
    role.mockImplementation((_env, tokens) => (tokens.guest === "g" ? "guest" : null));
  });

  it.each(["/", "/sources", "/settings", "/guests", "/items/yt-abc/share"])("is sent from %s to /items", (path) => {
    const r = call(path, { cookie: GUEST });
    expect(r.status).toBe(307);
    expect(location(r)).toBe("/items");
  });

  it("never gets the landing", () => {
    const r = call("/", { cookie: GUEST });
    expect(r.headers.get("x-middleware-rewrite")).toBeNull();
  });

  it("leaves /login in one hop to /items", () => {
    const r = call("/login", { cookie: GUEST });
    expect(r.status).toBe(307);
    expect(location(r)).toBe("/items");
  });

  it("reaches the item list and the item page", () => {
    expect(call("/items", { cookie: GUEST }).status).toBe(200);
    expect(call("/items/yt-abc", { cookie: GUEST }).status).toBe(200);
  });

  it("hands both cookies to the one role lookup", () => {
    call("/items", { cookie: `${OWNER}; ${GUEST}` });
    expect(role).toHaveBeenCalledWith(process.env, { owner: "o", guest: "g" });
  });
});

describe("the owner and the visitor are unchanged", () => {
  it("owner: / passes and /login goes to /", () => {
    role.mockReturnValue("owner");
    expect(call("/", { cookie: OWNER }).status).toBe(200);
    const r = call("/login", { cookie: OWNER });
    expect(r.status).toBe(307);
    expect(location(r)).toBe("/");
    expect(call("/sources", { cookie: OWNER }).status).toBe(200);
  });

  it("visitor: / is the landing with private no-store; /settings and /api go to the gate", () => {
    role.mockReturnValue(null);
    const landing = call("/");
    expect(landing.headers.get("x-middleware-rewrite")).toContain("/landing");
    expect(landing.headers.get("cache-control")).toBe("private, no-store");
    expect(location(call("/settings"))).toBe("/login");
    expect(call("/api/manual-run").status).toBe(401);
    expect(call("/api/health").status).toBe(200);
    expect(call("/api/client-error", { method: "POST" }).status).toBe(200);
  });

  it("a visitor's stale guest cookie is a visitor", () => {
    role.mockReturnValue(null);
    expect(location(call("/items", { cookie: GUEST }))).toBe("/login");
  });
});
