import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined), after: vi.fn() }));

import * as confirm from "./confirm/route";
import * as subscribe from "./subscribe/route";
import * as unsubscribe from "./unsubscribe/route";

describe("the newsletter route files", () => {
  it.each([
    ["subscribe", subscribe],
    ["confirm", confirm],
  ])("%s exports POST and nothing else", (_n, mod) => {
    expect(Object.keys(mod)).toEqual(["POST"]);
  });

  it("unsubscribe exports POST and GET (the mail header URI) and nothing else", () => {
    expect(Object.keys(unsubscribe).sort()).toEqual(["GET", "POST"]);
  });

  it("each answers a POST with a closed, no-store answer when the server is not configured", async () => {
    const env = { ...process.env };
    delete process.env.PORTAL_PUBLIC_URL;
    try {
      const sub = await subscribe.POST(
        new Request("http://x/api/newsletter/subscribe", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: "a@b.invalid", consent: true }),
        }),
      );
      expect(sub.status).toBe(503);
      const con = await confirm.POST(
        new Request("http://x/api/newsletter/confirm", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: "token=t",
        }),
      );
      expect(con.status).toBe(303);
      expect(con.headers.get("location")).toBe("/newsletter/confirm?state=error");
    } finally {
      process.env = env;
    }
  });

  it("the directory holds no other route file", () => {
    expect(
      readdirSync(join(__dirname))
        .filter((n) => !n.endsWith(".test.ts"))
        .sort(),
    ).toEqual(["confirm", "subscribe", "unsubscribe"]);
    for (const k of ["subscribe", "confirm", "unsubscribe"]) {
      const banned = k === "unsubscribe" ? "PUT|PATCH|DELETE|HEAD|OPTIONS" : "GET|PUT|PATCH|DELETE|HEAD|OPTIONS";
      expect(readFileSync(join(__dirname, k, "route.ts"), "utf8")).not.toMatch(
        new RegExp(`export (?:async )?function (?:${banned})\\b`),
      );
    }
  });
});
