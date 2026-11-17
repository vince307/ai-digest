import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("@/app/session", () => ({ readSessionCookie: vi.fn() }));
vi.mock("@/core/portal/login", () => ({ hasSession: vi.fn() }));
vi.mock("@/core/manual/status", () => ({ readManualStatus: vi.fn() }));

import { readSessionCookie } from "@/app/session";
import { readManualStatus } from "@/core/manual/status";
import { hasSession } from "@/core/portal/login";
import * as route from "./route";

const read = vi.mocked(readManualStatus);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(readSessionCookie).mockResolvedValue({ name: "s", value: "tok", secure: false });
  vi.mocked(hasSession).mockReturnValue(true);
});

describe("GET /api/manual-run", () => {
  it("answers 401 JSON without a session and reads nothing", async () => {
    vi.mocked(readSessionCookie).mockResolvedValue(null);
    const res = await route.GET();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
    expect(read).not.toHaveBeenCalled();
  });

  it("answers 401 for a cookie without a live session", async () => {
    vi.mocked(hasSession).mockReturnValue(false);
    expect((await route.GET()).status).toBe(401);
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
