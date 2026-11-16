import { describe, expect, it } from "vitest";
import { loginRedirectUrl } from "./login-redirect";

describe("loginRedirectUrl", () => {
  it("encodes the path and its query", () => {
    expect(loginRedirectUrl("/items/e2eVid01?thread=3")).toBe("/login?next=%2Fitems%2Fe2eVid01%3Fthread%3D3");
  });
  it("falls back to the root for anything that is not a same-origin path", () => {
    expect(loginRedirectUrl("//evil.example/x")).toBe("/login?next=%2F");
    expect(loginRedirectUrl("https://evil.example")).toBe("/login?next=%2F");
    expect(loginRedirectUrl("/\\evil")).toBe("/login?next=%2F");
  });
});
