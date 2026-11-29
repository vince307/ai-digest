import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  SUCCESS_MS,
  expiryOf,
  initialMessageState,
  inlineFor,
  reduceMessage,
  toastCoversAnchor,
  toastText,
  type MessageEvent,
  type MessageState,
} from "./action-message";

const run = (events: MessageEvent[], from: MessageState = initialMessageState) => events.reduce(reduceMessage, from);
const settle = (token: number, text: string, tone: "ok" | "warning" | "error" = "ok", source = "a"): MessageEvent => ({
  type: "settle",
  token,
  source,
  tone,
  text,
});

describe("reduceMessage", () => {
  it("start clears the current message and records the token", () => {
    const s = run([{ type: "start", source: "a", token: 1 }, settle(1, "Zapisano")]);
    const next = reduceMessage(s, { type: "start", source: "b", token: 2 });
    expect(next.current).toBeNull();
    expect(next.latestStart).toBe(2);
  });

  it("settle replaces the current message with a new id", () => {
    const s1 = run([{ type: "start", source: "a", token: 1 }, settle(1, "Pierwsze")]);
    const s2 = run([settle(1, "Drugie", "error")], s1);
    expect(s2.current?.text).toBe("Drugie");
    expect(s2.current?.id).not.toBe(s1.current?.id);
  });

  it("drops a superseded settle", () => {
    const s = run([
      { type: "start", source: "a", token: 1 },
      { type: "start", source: "b", token: 2 },
      settle(1, "Spóźnione"),
    ]);
    expect(s.current).toBeNull();
    const s2 = run([settle(2, "Aktualne", "ok", "b")], s);
    expect(s2.current?.text).toBe("Aktualne");
  });

  it("expire clears only the matching id", () => {
    const s = run([{ type: "start", source: "a", token: 1 }, settle(1, "Jedno")]);
    const oldId = s.current!.id;
    const s2 = run([{ type: "start", source: "a", token: 2 }, settle(2, "Drugie")], s);
    expect(reduceMessage(s2, { type: "expire", id: oldId }).current?.text).toBe("Drugie");
    expect(reduceMessage(s2, { type: "expire", id: s2.current!.id }).current).toBeNull();
  });

  it("reset clears the message, drops a settle started before it and accepts the next start", () => {
    const s = run([{ type: "start", source: "a", token: 1 }, settle(1, "x")]);
    const r = reduceMessage(s, { type: "reset" });
    expect(r.current).toBeNull();
    expect(reduceMessage(r, settle(1, "spóźnione")).current).toBeNull();
    expect(run([{ type: "start", source: "a", token: 2 }, settle(2, "nowe")], r).current?.text).toBe("nowe");
    expect(reduceMessage(initialMessageState, { type: "reset" }).current).toBeNull();
  });

  it("a stale code settle is an error", () => {
    const s = run([
      { type: "start", source: "a", token: 1 },
      { type: "settle", token: 1, source: "a", tone: "ok", text: "t", code: "stale" },
    ]);
    expect(s.current?.tone).toBe("error");
  });
});

describe("expiryOf, toastText, inlineFor", () => {
  const msg = (tone: "ok" | "warning" | "error") => ({ id: 1, source: "a", tone, text: "t" });

  it("expires ok at 5000 ms and never warning or error", () => {
    expect(SUCCESS_MS).toBe(5000);
    expect(expiryOf(msg("ok"))).toBe(5000);
    expect(expiryOf(msg("warning"))).toBeNull();
    expect(expiryOf(msg("error"))).toBeNull();
  });

  it("toastText is the text only for ok", () => {
    const ok = run([{ type: "start", source: "a", token: 1 }, settle(1, "Zapisano")]);
    const err = run([{ type: "start", source: "a", token: 1 }, settle(1, "Błąd", "error")]);
    expect(toastText(ok)).toBe("Zapisano");
    expect(toastText(err)).toBe("");
    expect(toastText(initialMessageState)).toBe("");
  });

  it("inlineFor answers only a non-ok message of the same source", () => {
    const err = run([{ type: "start", source: "a", token: 1 }, settle(1, "Błąd", "error")]);
    const ok = run([{ type: "start", source: "a", token: 1 }, settle(1, "Zapisano")]);
    expect(inlineFor(err, "a")?.text).toBe("Błąd");
    expect(inlineFor(err, "b")).toBeNull();
    expect(inlineFor(ok, "a")).toBeNull();
    expect(inlineFor(initialMessageState, "a")).toBeNull();
  });
});

describe("client-safe", () => {
  it("imports nothing from src/core", () => {
    const src = readFileSync(new URL("./action-message.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/from\s+["'][^"']*core\//);
  });
});

describe("toastCoversAnchor (row 4.7: the toast never covers the pressed control)", () => {
  // A 400 x 760 viewport, the toast 64 px high across the width (inset 16): bottom placement spans 680..744.
  const toast = { top: 10, bottom: 74, left: 16, right: 384 };
  it("a control at the viewport bottom is covered, so the toast goes to the top", () => {
    expect(toastCoversAnchor(toast, { top: 716, bottom: 760, left: 20, right: 380 }, 760, 16)).toBe(true);
  });
  it("a control above the toast's band is not covered", () => {
    expect(toastCoversAnchor(toast, { top: 600, bottom: 680, left: 20, right: 380 }, 760, 16)).toBe(false);
  });
  it("reads the toast's height, not its current position (a toast already at the top)", () => {
    expect(
      toastCoversAnchor(
        { top: 16, bottom: 80, left: 16, right: 384 },
        { top: 700, bottom: 720, left: 20, right: 60 },
        760,
        16,
      ),
    ).toBe(true);
  });
  it("a control beside the toast (desktop, toast on the right) is not covered", () => {
    expect(
      toastCoversAnchor(
        { top: 0, bottom: 46, left: 880, right: 1256 },
        { top: 700, bottom: 740, left: 500, right: 600 },
        760,
        24,
      ),
    ).toBe(false);
  });
});
