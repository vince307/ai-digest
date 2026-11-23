import { describe, expect, it } from "vitest";
import { LANDING_PATH, clientErrorOpen, landingRewrite } from "./gate";

describe("landingRewrite", () => {
  it("names the internal landing path", () => {
    expect(LANDING_PATH).toBe("/landing");
  });

  it.each([
    ["GET", "/"],
    ["HEAD", "/"],
  ])("logged-out %s %s gets the landing", (method, pathname) => {
    expect(landingRewrite(pathname, method, false)).toBe(true);
  });

  it.each([
    ["POST", "/"],
    ["PUT", "/"],
    ["OPTIONS", "/"],
    ["get", "/"],
  ])("logged-out %s %s keeps the gate", (method, pathname) => {
    expect(landingRewrite(pathname, method, false)).toBe(false);
  });

  it.each(["//", "/x", "/landing", "/items", "/login", "/api/health"])(
    "logged-out GET %s keeps the gate",
    (pathname) => {
      expect(landingRewrite(pathname, "GET", false)).toBe(false);
    },
  );

  it("signed-in GET / stays the dashboard", () => {
    expect(landingRewrite("/", "GET", true)).toBe(false);
  });
});

describe("clientErrorOpen", () => {
  it("opens exactly POST /api/client-error", () => {
    expect(clientErrorOpen("/api/client-error", "POST")).toBe(true);
  });
  it.each([
    ["/api/client-error", "GET"], ["/api/client-error", "HEAD"], ["/api/client-error", "PUT"], ["/api/client-error", "post"],
    ["/api/client-error/", "POST"], ["/api/client-error/x", "POST"], ["/api/manual-run", "POST"], ["/api", "POST"],
  ])("keeps the gate for %s %s", (p, m) => {
    expect(clientErrorOpen(p, m)).toBe(false);
  });
});
