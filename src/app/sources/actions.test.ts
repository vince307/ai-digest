import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/session", () => ({ requireOwner: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/core/sources/operations", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/core/sources/operations")>();
  return { ...actual, addSource: vi.fn(actual.addSource), removeSource: vi.fn(actual.removeSource) };
});

import { requireOwner } from "@/app/session";
import { resetPortalLog } from "@/core/portal/log";
import { addSource, removeSource } from "@/core/sources/operations";
import { revalidatePath } from "next/cache";
import { addSourceAction, removeSourceAction } from "./actions";

const SOURCES = `youtube:
  - handle: "@a"
  - handle: "@b"
blogs:
  - url: https://blog.example/feed
filters:
  min_duration_sec: 180
  max_age_days: 10
`;
let root: string;
let logs: string[];
let errorSpy: ReturnType<typeof vi.spyOn>;
let fetchSpy: ReturnType<typeof vi.spyOn>;
const saved = { ...process.env };
const form = (input: string | null) => {
  const f = new FormData();
  if (input !== null) f.set("input", input);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  resetPortalLog();
  root = mkdtempSync(join(tmpdir(), "sources-actions-"));
  writeFileSync(join(root, "sources.yaml"), SOURCES);
  process.env.AI_DIGEST_ROOT = root;
  delete process.env.AI_DIGEST_ENGINE_ROOT;
  delete process.env.YOUTUBE_API_KEY;
  vi.mocked(requireOwner).mockResolvedValue({ name: "s", value: "t", secure: false });
  logs = [];
  errorSpy = vi.spyOn(console, "error").mockImplementation((l: string) => void logs.push(String(l)));
});
afterEach(() => {
  errorSpy.mockRestore();
  fetchSpy?.mockRestore();
  process.env = { ...saved };
  rmSync(root, { recursive: true, force: true });
});

const store = () => join(root, "data", "sources.yaml");

describe("source actions", () => {
  it("every action refuses a guest or a visitor before it does anything", async () => {
    vi.mocked(requireOwner).mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(addSourceAction(null, form("https://new.example/feed"))).rejects.toThrow("NEXT_REDIRECT");
    await expect(removeSourceAction(null, form("@a"))).rejects.toThrow("NEXT_REDIRECT");
    expect(addSource).not.toHaveBeenCalled();
    expect(removeSource).not.toHaveBeenCalled();
    expect(existsSync(join(root, "data"))).toBe(false);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(logs).toEqual([]);
  });

  it("add: a channel with no key is unavailable, with no fetch and no write", async () => {
    fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network must not be used"));
    const state = await addSourceAction(null, form("@newguy"));
    expect(state).toEqual({ tone: "error", code: "no_key" });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(existsSync(store())).toBe(false);
    expect(logs).toEqual(["portal: source_add result=unavailable kind=channel"]);
  });

  it("add: calls the shared addSource with the engine root and the process env, then revalidates /sources and /", async () => {
    vi.mocked(addSource).mockResolvedValueOnce({
      status: "added",
      kind: "blog",
      key: "https://x.example/feed",
      warnings: [],
    });
    const state = await addSourceAction(null, form("  https://x.example/feed "));
    expect(state).toEqual({ tone: "ok", code: "added" });
    const [deps, input] = vi.mocked(addSource).mock.calls[0];
    expect(deps.root).toBe(root);
    expect(deps.env).toBe(process.env);
    expect(input).toBe("  https://x.example/feed ");
    expect(vi.mocked(revalidatePath).mock.calls.map((c) => c[0])).toEqual(["/sources", "/"]);
    expect(logs).toEqual(["portal: source_add result=added kind=blog"]);
  });

  it("add: AI_DIGEST_ENGINE_ROOT wins over AI_DIGEST_ROOT", async () => {
    vi.mocked(addSource).mockResolvedValueOnce({ status: "busy" });
    process.env.AI_DIGEST_ENGINE_ROOT = "/srv/engine-x";
    await addSourceAction(null, form("https://x.example/feed"));
    expect(vi.mocked(addSource).mock.calls[0][0].root).toBe("/srv/engine-x");
  });

  it.each([
    [
      { status: "added", kind: "channel", key: "@n", warnings: ["no_videos"] },
      { tone: "warning", code: "added", warnings: ["no_videos"] },
      "added",
      "channel",
    ],
    [
      { status: "refused", kind: "blog", reason: "duplicate", detail: "https://secret.example is a duplicate" },
      { tone: "warning", code: "duplicate" },
      "refused",
      "blog",
    ],
    [
      { status: "refused", kind: "unknown", reason: "invalid_input", detail: "x" },
      { tone: "warning", code: "invalid_input" },
      "refused",
      "unknown",
    ],
    [
      { status: "refused", kind: "blog", reason: "blocked_address", detail: "x" },
      { tone: "warning", code: "blocked_address" },
      "blocked",
      "blog",
    ],
    [
      { status: "unavailable", kind: "channel", reason: "no_key" },
      { tone: "error", code: "no_key" },
      "unavailable",
      "channel",
    ],
    [
      { status: "temporary", kind: "blog", detail: "feed request failed https://secret.example" },
      { tone: "error", code: "temporary" },
      "temporary",
      "blog",
    ],
    [{ status: "busy" }, { tone: "error", code: "busy" }, "busy", "unknown"],
    [{ status: "failed", detail: "boom /srv/engine/data" }, { tone: "error", code: "failed" }, "failed", "unknown"],
  ] as const)("add: result %# maps to a state with fixed words and one log line", async (result, state, word, kind) => {
    vi.mocked(addSource).mockResolvedValueOnce(result as never);
    expect(await addSourceAction(null, form("https://secret.example/feed"))).toEqual(state);
    expect(logs).toEqual([`portal: source_add result=${word} kind=${kind}`]);
    expect(JSON.stringify([state, logs])).not.toContain("secret");
  });

  it("add: a result that is not a success does not revalidate", async () => {
    vi.mocked(addSource).mockResolvedValueOnce({ status: "busy" });
    await addSourceAction(null, form("https://x.example/feed"));
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("add: a missing field is invalid_input; no operation write happens", async () => {
    expect(await addSourceAction(null, form(null))).toEqual({ tone: "warning", code: "invalid_input" });
    expect(existsSync(store())).toBe(false);
  });

  it("an input longer than 2048 characters reaches the operations as empty (invalid_input) for add and remove", async () => {
    const long = `https://x.example/${"a".repeat(2048)}`;
    expect(await addSourceAction(null, form(long))).toEqual({ tone: "warning", code: "invalid_input" });
    expect(await removeSourceAction(null, form(long))).toEqual({ tone: "warning", code: "invalid_input" });
    expect(existsSync(store())).toBe(false);
  });

  it("add: an unconfigured engine root is unavailable and writes nothing", async () => {
    delete process.env.AI_DIGEST_ROOT;
    expect(await addSourceAction(null, form("https://x.example/feed"))).toEqual({ tone: "error", code: "unavailable" });
    expect(addSource).not.toHaveBeenCalled();
    expect(logs).toEqual(["portal: source_add result=unavailable kind=unknown"]);
  });

  it("add: an exception inside the operation is failed, with no message in the state or the log", async () => {
    vi.mocked(addSource).mockRejectedValueOnce(new Error("secret path /srv/x"));
    expect(await addSourceAction(null, form("https://x.example/feed"))).toEqual({ tone: "error", code: "failed" });
    expect(logs).toEqual(["portal: source_add result=failed kind=unknown | Error"]);
  });

  it("add: a failed result logs the name and code of its error as the tail, never the message", async () => {
    vi.mocked(addSource).mockResolvedValueOnce({
      status: "failed",
      detail: "boom /srv/engine",
      error: Object.assign(new Error("secret /srv/engine"), { code: "EACCES" }),
    });
    await addSourceAction(null, form("https://x.example/feed"));
    expect(logs).toEqual(["portal: source_add result=failed kind=unknown | Error EACCES"]);
  });

  it("add: a temporary result logs its cause word", async () => {
    vi.mocked(addSource).mockResolvedValueOnce({
      status: "temporary",
      kind: "blog",
      detail: "https://secret.example",
      cause: "dns",
    });
    expect(await addSourceAction(null, form("https://x.example/feed"))).toEqual({ tone: "error", code: "temporary" });
    expect(logs).toEqual(["portal: source_add result=temporary kind=blog cause=dns"]);
  });

  it("remove: a thrown error and a failed result log the error name and code as the tail", async () => {
    vi.mocked(removeSource).mockResolvedValueOnce({
      status: "failed",
      detail: "x",
      error: Object.assign(new Error("m"), { code: "ENOSPC" }),
    });
    await removeSourceAction(null, form("@a"));
    vi.mocked(removeSource).mockRejectedValueOnce(new TypeError("secret"));
    await removeSourceAction(null, form("@a"));
    expect(logs).toEqual([
      "portal: source_remove result=failed | Error ENOSPC",
      "portal: source_remove result=failed | TypeError",
    ]);
  });

  it("remove: removes through the shared removeSource, writes the store and revalidates", async () => {
    const state = await removeSourceAction(null, form("@b"));
    expect(state).toEqual({ tone: "ok", code: "removed" });
    expect(readFileSync(store(), "utf8")).not.toContain("@b");
    expect(readFileSync(join(root, "sources.yaml"), "utf8")).toBe(SOURCES);
    expect(vi.mocked(revalidatePath).mock.calls.map((c) => c[0])).toEqual(["/sources", "/"]);
    expect(logs).toEqual(["portal: source_remove result=removed"]);
  });

  it.each([
    [{ status: "refused", reason: "last_channel" }, { tone: "warning", code: "last_channel" }, "refused", false],
    // The list the owner saw was stale (the source is already gone): the page is refreshed.
    [{ status: "refused", reason: "not_listed" }, { tone: "warning", code: "not_listed" }, "refused", true],
    [{ status: "busy" }, { tone: "error", code: "busy" }, "busy", false],
    [{ status: "failed", detail: "boom /srv" }, { tone: "error", code: "failed" }, "failed", false],
  ] as const)("remove: result %# maps to a state and one log line", async (result, state, word, revalidated) => {
    vi.mocked(removeSource).mockResolvedValueOnce(result as never);
    expect(await removeSourceAction(null, form("@a"))).toEqual(state);
    expect(logs).toEqual([`portal: source_remove result=${word}`]);
    expect(vi.mocked(revalidatePath).mock.calls.map((c) => c[0])).toEqual(revalidated ? ["/sources", "/"] : []);
  });

  it("remove: an unconfigured engine root is unavailable", async () => {
    delete process.env.AI_DIGEST_ROOT;
    expect(await removeSourceAction(null, form("@a"))).toEqual({ tone: "error", code: "unavailable" });
    expect(removeSource).not.toHaveBeenCalled();
    expect(logs).toEqual(["portal: source_remove result=unavailable kind=unknown"]);
  });

  it("the same key can be logged twice in a row (each result is one event)", async () => {
    vi.mocked(addSource).mockResolvedValue({ status: "busy" });
    await addSourceAction(null, form("https://x.example/feed"));
    await addSourceAction(null, form("https://x.example/feed"));
    expect(logs).toHaveLength(2);
  });
});
