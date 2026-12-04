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
const DEMO = "ai_digest_demo=d";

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

  it("hands the three cookies to the one role lookup", () => {
    call("/items", { cookie: `${OWNER}; ${GUEST}` });
    expect(role).toHaveBeenCalledWith(process.env, { owner: "o", guest: "g", demo: undefined });
  });
});

describe("a signed-in demo visitor", () => {
  beforeEach(() => {
    role.mockImplementation((_env, tokens) => (tokens.demo === "d" ? "demo" : null));
  });

  it("is sent from the share page to its item page", () => {
    const r = call("/items/yt-abc/share", { cookie: DEMO });
    expect(r.status).toBe(307);
    expect(location(r)).toBe("/items/yt-abc");
  });

  it.each(["/", "/sources", "/settings", "/guests"])("reaches the read-only view %s", (path) => {
    expect(call(path, { cookie: DEMO }).status).toBe(200);
  });

  it("never gets the landing and leaves /login in one hop to the dashboard", () => {
    expect(call("/", { cookie: DEMO }).headers.get("x-middleware-rewrite")).toBeNull();
    const r = call("/login", { cookie: DEMO });
    expect(r.status).toBe(307);
    expect(location(r)).toBe("/");
  });

  it("reaches the item list and the item page", () => {
    expect(call("/items", { cookie: DEMO }).status).toBe(200);
    expect(call("/items/yt-abc", { cookie: DEMO }).status).toBe(200);
  });

  it("hands the demo cookie to the one role lookup", () => {
    call("/items", { cookie: `${OWNER}; ${GUEST}; ${DEMO}` });
    expect(role).toHaveBeenCalledWith(process.env, { owner: "o", guest: "g", demo: "d" });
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

describe("the tester request (logged out)", () => {
  beforeEach(() => role.mockReturnValue(null));

  it("POST /api/tester-request passes", () => {
    const r = call("/api/tester-request", { method: "POST" });
    expect(r.status).toBe(200);
    expect(r.headers.get("x-middleware-next")).toBe("1");
  });

  it.each([
    ["GET", "/api/tester-request"],
    ["HEAD", "/api/tester-request"],
    ["PUT", "/api/tester-request"],
    ["DELETE", "/api/tester-request"],
    ["POST", "/api/tester-request/"],
    ["POST", "/api/tester-request/x"],
    ["POST", "/api/tester-requests"],
  ])("%s %s is 401", (method, path) => {
    expect(call(path, { method }).status).toBe(401);
  });
});

describe("the newsletter door (logged out)", () => {
  beforeEach(() => role.mockReturnValue(null));
  const isGated = (r: Response) => r.status === 401 || (r.status === 307 && location(r) === "/login");

  it.each(["/newsletter/confirm", "/newsletter/unsubscribe"])("GET and HEAD of %s pass with both headers", (path) => {
    for (const method of ["GET", "HEAD"]) {
      const r = call(path, { method });
      expect(r.status).toBe(200);
      expect(r.headers.get("x-middleware-next")).toBe("1");
      expect(r.headers.get("cache-control")).toBe("private, no-store");
      expect(r.headers.get("referrer-policy")).toBe("no-referrer");
    }
  });

  it.each(["GET", "HEAD"])("%s /api/newsletter/unsubscribe passes (the mail header URI)", (method) => {
    const r = call("/api/newsletter/unsubscribe", { method });
    expect(r.status).toBe(200);
    expect(r.headers.get("x-middleware-next")).toBe("1");
  });

  it.each(["/api/newsletter/subscribe", "/api/newsletter/confirm", "/api/newsletter/unsubscribe"])(
    "POST %s passes",
    (path) => {
      const r = call(path, { method: "POST" });
      expect(r.status).toBe(200);
      expect(r.headers.get("x-middleware-next")).toBe("1");
    },
  );

  it.each([
    ["PUT", "/api/newsletter/subscribe"],
    ["GET", "/api/newsletter/subscribe"],
    ["DELETE", "/api/newsletter/confirm"],
    ["PUT", "/api/newsletter/unsubscribe"],
    ["GET", "/api/newsletter/confirm"],
    ["HEAD", "/api/newsletter/subscribe"],
    ["POST", "/api/newsletter/subscribe/"],
    ["POST", "/api/newsletter/other"],
    ["POST", "/api/newsletter"],
  ])("%s %s is 401", (method, path) => {
    expect(call(path, { method }).status).toBe(401);
  });

  it.each([
    ["POST", "/newsletter/confirm"],
    ["PUT", "/newsletter/unsubscribe"],
    ["GET", "/newsletter"],
    ["GET", "/newsletter/confirm/x"],
    ["GET", "/newsletter/confirmx"],
    ["GET", "/newsletter/"],
  ])("%s %s stays behind the login redirect", (method, path) => {
    expect(isGated(call(path, { method }))).toBe(true);
  });

  it("a gated neighbour carries no newsletter headers", () => {
    expect(call("/newsletter/confirmx").headers.get("referrer-policy")).toBeNull();
  });

  it("the page headers hold for a signed-in caller too", () => {
    role.mockReturnValue("owner");
    const r = call("/newsletter/confirm", { cookie: OWNER });
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("a signed-in guest is not redirected away from the pages", () => {
    role.mockReturnValue("guest");
    expect(call("/newsletter/unsubscribe", { cookie: GUEST }).status).toBe(200);
  });
});

describe("the demo request door (logged out)", () => {
  beforeEach(() => role.mockReturnValue(null));

  it.each(["GET", "HEAD", "POST"])("%s /api/demo/request passes", (method) => {
    const r = call("/api/demo/request", { method });
    expect(r.status).toBe(200);
    expect(r.headers.get("x-middleware-next")).toBe("1");
  });

  it.each([
    ["PUT", "/api/demo/request"],
    ["DELETE", "/api/demo/request"],
    ["POST", "/api/demo/request/"],
    ["POST", "/api/demo/request/x"],
    ["POST", "/api/demo"],
    ["GET", "/api/demo/requests"],
  ])("%s %s is 401", (method, path) => {
    expect(call(path, { method }).status).toBe(401);
  });
});
