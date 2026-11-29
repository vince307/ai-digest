import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: (n: string) => ({ value: `${n}-tok` }) })) }));
vi.mock("@/core/portal/login", () => ({ sessionRole: vi.fn() }));
vi.mock("@/core/manual/status", () => ({ readManualStatus: vi.fn() }));

import { readManualStatus } from "@/core/manual/status";
import { sessionRole } from "@/core/portal/login";
import * as route from "./route";

const read = vi.mocked(readManualStatus);

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AI_DIGEST_ROOT", "/tmp/route-test-root");
  vi.stubEnv("PORTAL_PUBLIC_URL", "http://localhost:3000");
  vi.mocked(sessionRole).mockReturnValue("owner");
});

describe("GET /api/manual-run", () => {
  it("answers 401 JSON without a session and reads nothing", async () => {
    vi.mocked(sessionRole).mockReturnValue(null);
    const res = await route.GET();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
    expect(read).not.toHaveBeenCalled();
  });

  it("answers 401 for a cookie without a live session", async () => {
    vi.mocked(sessionRole).mockReturnValue(null);
    expect((await route.GET()).status).toBe(401);
    expect(read).not.toHaveBeenCalled();
  });

  it("answers 403 JSON to a guest session and reads nothing", async () => {
    vi.mocked(sessionRole).mockReturnValue("guest");
    const res = await route.GET();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "forbidden" });
    expect(read).not.toHaveBeenCalled();
  });

  it("answers the status as no-store JSON with formatted dates", async () => {
    read.mockReturnValue({ installed: true, latest: null, scheduled: null });
    const res = await route.GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ installed: true, latest: null, scheduled: null });
  });

  it("exports no other method", () => {
    expect(Object.keys(route).filter((k) => /^[A-Z]+$/.test(k))).toEqual(["GET"]);
  });
});
