import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/session", () => ({ requireOwner: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/core/guests/operations", () => ({
  inviteGuest: vi.fn(),
  reinviteGuest: vi.fn(),
  disableGuest: vi.fn(),
  enableGuest: vi.fn(),
  removeGuest: vi.fn(),
}));

import { requireOwner } from "@/app/session";
import {
  disableGuest,
  enableGuest,
  inviteGuest,
  reinviteGuest,
  removeGuest,
  type InviteResult,
} from "@/core/guests/operations";
import { resetPortalLog } from "@/core/portal/log";
import { revalidatePath } from "next/cache";
import {
  disableGuestAction,
  enableGuestAction,
  inviteGuestAction,
  reinviteGuestAction,
  removeGuestAction,
} from "./actions";

const ADDRESS = "ala.kowalska@example.org";
let root: string;
let logs: string[];
let errorSpy: ReturnType<typeof vi.spyOn>;
const saved = { ...process.env };
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  resetPortalLog();
  root = mkdtempSync(join(tmpdir(), "guests-actions-"));
  process.env.AI_DIGEST_ROOT = root;
  vi.mocked(requireOwner).mockResolvedValue({ name: "s", value: "t", secure: false });
  logs = [];
  errorSpy = vi.spyOn(console, "error").mockImplementation((l: string) => void logs.push(String(l)));
});
afterEach(() => {
  errorSpy.mockRestore();
  process.env = { ...saved };
  rmSync(root, { recursive: true, force: true });
});

describe("guest actions", () => {
  it("every action refuses a guest or a visitor before the operation runs", async () => {
    vi.mocked(requireOwner).mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(inviteGuestAction(null, form({ address: ADDRESS }))).rejects.toThrow("NEXT_REDIRECT");
    for (const a of [reinviteGuestAction, disableGuestAction, enableGuestAction, removeGuestAction])
      await expect(a(null, form({ id: "1" }))).rejects.toThrow("NEXT_REDIRECT");
    for (const op of [inviteGuest, reinviteGuest, disableGuest, enableGuest, removeGuest])
      expect(op).not.toHaveBeenCalled();
    expect(existsSync(join(root, "data"))).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(logs).toEqual([]);
  });

  it("invite: calls the shared operation with the typed address, logs fixed words, revalidates", async () => {
    vi.mocked(inviteGuest).mockResolvedValue({ result: "sent", guestId: 3 });
    expect(await inviteGuestAction(null, form({ address: ADDRESS }))).toEqual({ tone: "ok", code: "invited" });
    expect(inviteGuest).toHaveBeenCalledWith(process.env, ADDRESS);
    expect(revalidatePath).toHaveBeenCalledWith("/guests");
    expect(logs).toEqual(["portal: guest_admin=invite result=sent"]);
  });

  it.each<[InviteResult, string, string]>([
    [{ result: "failed", smtp: "550" }, "send_failed", "portal: guest_admin=invite result=failed smtp=550"],
    [{ result: "cap" }, "cap", "portal: guest_admin=invite result=cap"],
    [{ result: "busy" }, "busy", "portal: guest_admin=invite result=busy"],
    [{ result: "refused", reason: "exists" }, "exists", "portal: guest_admin=invite result=refused reason=exists"],
    [{ result: "refused", reason: "owner" }, "owner", "portal: guest_admin=invite result=refused reason=owner"],
    [
      { result: "refused", reason: "config", missing: ["SMTP_HOST"] },
      "config",
      "portal: guest_admin=invite result=refused reason=config",
    ],
    [{ result: "refused", reason: "invalid" }, "invalid", "portal: guest_admin=invite result=refused reason=invalid"],
  ])("invite: %j logs one fixed line and shows %s", async (result, code, line) => {
    vi.mocked(inviteGuest).mockResolvedValue(result);
    const state = await inviteGuestAction(null, form({ address: ADDRESS }));
    expect(state?.code).toBe(code);
    expect(logs).toEqual([line]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("invite: a missing or oversized field is invalid and never reaches the operation", async () => {
    expect((await inviteGuestAction(null, new FormData()))?.code).toBe("invalid");
    expect((await inviteGuestAction(null, form({ address: "a".repeat(400) })))?.code).toBe("invalid");
    expect(inviteGuest).not.toHaveBeenCalled();
  });

  it("reinvite, disable, enable and remove call their operation with the numeric id and log one line each", async () => {
    vi.mocked(reinviteGuest).mockResolvedValue({ result: "sent", guestId: 4 });
    vi.mocked(disableGuest).mockReturnValue({ result: "ok" });
    vi.mocked(enableGuest).mockReturnValue({ result: "refused", reason: "state" });
    vi.mocked(removeGuest).mockReturnValue({ result: "busy" });
    expect((await reinviteGuestAction(null, form({ id: "4" })))?.code).toBe("reinvited");
    expect((await disableGuestAction(null, form({ id: "4" })))?.code).toBe("disabled");
    expect((await enableGuestAction(null, form({ id: "4" })))?.code).toBe("state");
    expect((await removeGuestAction(null, form({ id: "4" })))?.code).toBe("busy");
    expect(reinviteGuest).toHaveBeenCalledWith(process.env, 4);
    expect(removeGuest).toHaveBeenCalledWith(process.env, 4);
    expect(logs).toEqual([
      "portal: guest_admin=reinvite result=sent",
      "portal: guest_admin=disable result=ok",
      "portal: guest_admin=enable result=refused reason=state",
      "portal: guest_admin=remove result=busy",
    ]);
  });

  it("a bad id is not_found and reaches no operation", async () => {
    for (const id of ["", "0", "-1", "1.5", "abc", "99999999999"])
      expect((await removeGuestAction(null, form({ id })))?.code).toBe("not_found");
    expect(removeGuest).not.toHaveBeenCalled();
  });

  it("a not_found refusal refreshes the stale list; an exception is failed with its name only in the log", async () => {
    vi.mocked(removeGuest).mockReturnValue({ result: "refused", reason: "not_found" });
    await removeGuestAction(null, form({ id: "2" }));
    expect(revalidatePath).toHaveBeenCalledWith("/guests");
    logs.length = 0;
    vi.mocked(disableGuest).mockImplementation(() => {
      throw Object.assign(new Error(`boom ${ADDRESS}`), { code: "SQLITE_FULL" });
    });
    expect((await disableGuestAction(null, form({ id: "2" })))?.code).toBe("failed");
    expect(logs).toEqual(["portal: guest_admin=disable result=failed | Error SQLITE_FULL"]);
  });

  it("no captured line ever contains an address", async () => {
    vi.mocked(inviteGuest).mockResolvedValue({ result: "failed", smtp: "550" });
    await inviteGuestAction(null, form({ address: ADDRESS }));
    expect(logs.join("\n")).not.toContain("@");
  });
});
