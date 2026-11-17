import { describe, expect, it } from "vitest";
import { LANDING_PATH, landingRewrite } from "./gate";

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
