import Database from "better-sqlite3";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TURN_MAX_MS } from "./chat";
import { openDatabase } from "./open";
import {
  beginSend,
  closeShareDbs,
  countGenerationsSince,
  countSendsSince,
  createShare,
  finishGeneration,
  finishSend,
  latestShare,
  readShare,
  recentRecipients,
  saveDraft,
  settleStaleShares,
  shareDbPath,
  shareMigrationsDir,
  updateGenerating,
} from "./share";

let root: string;
let env: Record<string, string | undefined>;
const T0 = new Date("2026-11-16T10:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const DRAFT = { subject: "Temat", markdown: "# Treść", recipients: ["a@example.com"] };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "share-"));
  env = { AI_DIGEST_ROOT: root };
});
afterEach(() => {
  closeShareDbs();
  rmSync(root, { recursive: true, force: true });
});

function draftShare(item = "item-1", when = T0): number {
  const id = createShare(env, { itemId: item, threadId: 1, language: "en", model: "m" }, when);
  finishGeneration(env, id, { status: "draft", reason: null, subject: "S", markdown: "M" }, when);
  return id;
}

describe("share.db track", () => {
  it("lives at <engine root>/data/share.db, and nowhere without a root", () => {
    expect(shareDbPath({ AI_DIGEST_ROOT: "/r" })).toBe(join("/r", "data", "share.db"));
    expect(shareDbPath({ AI_DIGEST_ENGINE_ROOT: "/e", AI_DIGEST_ROOT: "/r" })).toBe(join("/e", "data", "share.db"));
    expect(shareDbPath({})).toBeNull();
  });

  it("migrates a fresh file to user_version 1 with one forward-only file", () => {
    createShare(env, { itemId: "item-1", threadId: 1, language: "en", model: null }, T0);
    const db = new Database(shareDbPath(env) as string, { readonly: true });
    expect(db.pragma("user_version", { simple: true })).toBe(1);
    db.close();
    expect(readdirSync(shareMigrationsDir).filter((f) => f.endsWith(".sql"))).toEqual(["0001_shares.sql"]);
  });

  it("readers and settle answer empty on an absent file and never create it", () => {
    expect(latestShare(env, "item-1", 1)).toBeNull();
    expect(readShare(env, 1)).toBeNull();
    expect(countGenerationsSince(env, at(-1000))).toBe(0);
    expect(countSendsSince(env, at(-1000))).toBe(0);
    expect(recentRecipients(env)).toEqual([]);
    expect(settleStaleShares(env, T0)).toBe(0);
    expect(existsSync(join(root, "data", "share.db"))).toBe(false);
    expect(existsSync(join(root, "data"))).toBe(false);
  });

  it("refuses a file newer than the code with DB_TOO_NEW", () => {
    mkdirSync(join(root, "data"));
    const db = openDatabase(join(root, "data", "share.db"), shareMigrationsDir);
    db.pragma("user_version = 2");
    db.close();
    expect(() => countGenerationsSince(env, T0)).toThrow(/newer than the code/);
  });
});

describe("share lifecycle", () => {
  it("generates a draft, streams text, and finds the latest share of a thread", () => {
    const id = createShare(env, { itemId: "item-1", threadId: 1, language: "pl", model: "m" }, T0);
    expect(readShare(env, id)?.status).toBe("generating");
    updateGenerating(env, id, "partial", at(1000));
    expect(readShare(env, id)?.markdown).toBe("partial");
    finishGeneration(env, id, { status: "draft", reason: null, subject: "Temat", markdown: "Całość" }, at(2000));
    expect(latestShare(env, "item-1", 1)).toMatchObject({ id, status: "draft", subject: "Temat", markdown: "Całość", language: "pl" });
    const id2 = createShare(env, { itemId: "item-1", threadId: 1, language: "pl", model: "m" }, at(3000));
    expect(latestShare(env, "item-1", 1)?.id).toBe(id2);
    expect(latestShare(env, "item-1", 2)).toBeNull();
  });

  it("saveDraft only touches a draft and marks it edited", () => {
    const id = draftShare();
    expect(saveDraft(env, id, DRAFT, at(10))).toBe(true);
    expect(readShare(env, id)).toMatchObject({ edited: true, subject: "Temat", recipients: ["a@example.com"] });
    const gen = createShare(env, { itemId: "item-1", threadId: 1, language: "en", model: null }, at(20));
    expect(saveDraft(env, gen, DRAFT, at(30))).toBe(false);
  });
});

describe("send transition", () => {
  it("two beginSend calls on one draft: exactly one ok, the other busy", () => {
    const id = draftShare();
    expect(beginSend(env, id, DRAFT, at(10), false, 10)).toBe("ok");
    expect(beginSend(env, id, DRAFT, at(11), false, 10)).toBe("busy");
    expect(readShare(env, id)?.status).toBe("sending");
  });

  it("an uncertain share needs allowUncertain", () => {
    const id = draftShare();
    beginSend(env, id, DRAFT, at(10), false, 10);
    finishSend(env, id, { status: "uncertain" }, at(20));
    expect(beginSend(env, id, DRAFT, at(30), false, 10)).toBe("busy");
    expect(beginSend(env, id, DRAFT, at(31), true, 10)).toBe("ok");
  });

  it("two drafts at 9 sends of the day: exactly one ok, one cap", () => {
    for (let i = 0; i < 9; i += 1) {
      const s = draftShare(`i${i}`);
      expect(beginSend(env, s, DRAFT, at(100 + i), false, 10)).toBe("ok");
      finishSend(env, s, { status: "sent", messageId: `<${i}@x>`, html: "<p/>" }, at(200 + i));
    }
    const a = draftShare("a");
    const b = draftShare("b");
    const results = [beginSend(env, a, DRAFT, at(500), false, 10), beginSend(env, b, DRAFT, at(501), false, 10)];
    expect(results.sort()).toEqual(["cap", "ok"]);
    expect(countSendsSince(env, at(0))).toBe(10);
  });

  it("a row already sending on a day at the cap is busy, not cap", () => {
    let last = 0;
    for (let i = 0; i < 10; i += 1) {
      last = draftShare(`c${i}`);
      expect(beginSend(env, last, DRAFT, at(100 + i), false, 10)).toBe("ok");
    }
    expect(beginSend(env, last, DRAFT, at(200), false, 10)).toBe("busy");
    expect(beginSend(env, draftShare("next"), DRAFT, at(201), false, 10)).toBe("cap");
  });

  it("finishSend records sent, a retryable failure back to draft, and the recipients feed the chips newest first", () => {
    const a = draftShare("a");
    beginSend(env, a, { ...DRAFT, recipients: ["x@example.com", "y@example.com"] }, at(10), false, 10);
    finishSend(env, a, { status: "sent", messageId: "<1@x>", html: "<p>x</p>" }, at(20));
    expect(readShare(env, a)).toMatchObject({ status: "sent", messageId: "<1@x>" });
    const b = draftShare("b");
    beginSend(env, b, { ...DRAFT, recipients: ["y@example.com", "z@example.com"] }, at(30), false, 10);
    finishSend(env, b, { status: "draft", reason: "send_failed" }, at(40));
    expect(readShare(env, b)).toMatchObject({ status: "draft", reason: "send_failed" });
    expect(recentRecipients(env)).toEqual(["x@example.com", "y@example.com"]);
    beginSend(env, b, { ...DRAFT, recipients: ["y@example.com", "z@example.com"] }, at(50), false, 10);
    finishSend(env, b, { status: "sent", messageId: "<2@x>", html: "<p/>" }, at(60));
    expect(recentRecipients(env)).toEqual(["y@example.com", "z@example.com", "x@example.com"]);
  });
});

describe("settleStaleShares", () => {
  it("settles a stale generating row to generation_failed/interrupted and a stale sending row to uncertain", () => {
    const gen = createShare(env, { itemId: "g", threadId: 1, language: "en", model: null }, T0);
    const snd = draftShare("s");
    beginSend(env, snd, DRAFT, T0, false, 10);
    const fresh = createShare(env, { itemId: "f", threadId: 1, language: "en", model: null }, at(TURN_MAX_MS + 30_000));
    expect(settleStaleShares(env, at(TURN_MAX_MS + 61_001))).toBe(1);
    expect(readShare(env, gen)).toMatchObject({ status: "generation_failed", reason: "interrupted" });
    expect(readShare(env, fresh)?.status).toBe("generating");
    expect(readShare(env, snd)?.status).toBe("sending");
    expect(settleStaleShares(env, at(10 * 60_000 + 1))).toBeGreaterThanOrEqual(1);
    expect(readShare(env, snd)?.status).toBe("uncertain");
  });
});

describe("generation budget count", () => {
  it("counts every row created since, any status", () => {
    draftShare("a", at(-86_400_000));
    createShare(env, { itemId: "b", threadId: 1, language: "en", model: null }, at(1000));
    draftShare("c", at(2000));
    expect(countGenerationsSince(env, T0)).toBe(2);
  });
});
