import { describe, expect, it } from "vitest";
import { stateBlock } from "./availability-copy";
import {
  BUSY_TEXT,
  endAnnouncement,
  errorText,
  GENERIC_ERROR,
  pausedText,
  statusLine,
  STREAMING_LABEL,
  TOKEN_REJECTED,
} from "./status-copy";

describe("statusLine", () => {
  it("keeps the second sentence only when some text was kept", () => {
    expect(statusLine("stopped", true)).toBe("Zatrzymano. Zachowano częściową odpowiedź.");
    expect(statusLine("interrupted", true)).toBe("Połączenie przerwane. Zachowano otrzymany tekst.");
    expect(statusLine("paused", true)).toBe("Rozmowa wstrzymana. Zachowano otrzymany tekst.");
  });

  it("drops it when the answer is empty", () => {
    expect(statusLine("stopped", false)).toBe("Zatrzymano.");
    expect(statusLine("interrupted", false)).toBe("Połączenie przerwane.");
    expect(statusLine("paused", false)).toBe("Rozmowa wstrzymana.");
  });

  it("error and streaming do not depend on the text; complete has no line", () => {
    for (const has of [true, false]) {
      expect(statusLine("error", has)).toBe("Nie udało się dokończyć odpowiedzi.");
      expect(statusLine("streaming", has)).toBe(STREAMING_LABEL);
      expect(statusLine("complete", has)).toBeNull();
    }
    expect(STREAMING_LABEL).toBe("Generowanie odpowiedzi…");
  });

  it("a saved answer the subscription refused keeps the token sentence (G2); other reasons stay generic", () => {
    expect(statusLine("error", false, "auth")).toBe(TOKEN_REJECTED);
    expect(statusLine("error", true, "error")).toBe(GENERIC_ERROR);
    expect(statusLine("error", false, null)).toBe(GENERIC_ERROR);
    expect(statusLine("paused", false, "auth")).toBe("Rozmowa wstrzymana.");
  });
});

describe("live end copy", () => {
  it("G1: a limit pause names the end time in Warsaw time, like the page's state block", () => {
    // 2026-11-17T10:00Z is 11:00 in Warsaw (CET).
    expect(pausedText("limit", "2026-11-17T10:00:00.000Z")).toBe("Rozmowa wstrzymana: limit subskrypcji (do 11:00).");
    expect(pausedText("limit", "2026-11-17T10:00:00.000Z")).toBe(stateBlock({ state: "paused", until: "11:00" })?.text);
    expect(pausedText("window", "2026-11-17T10:00:00.000Z")).toContain("(do 11:00)");
    expect(pausedText("limit", null)).toBe("Rozmowa wstrzymana: limit subskrypcji.");
  });
  it("G1: the other refusal words use the state block sentences, an unknown word none", () => {
    expect(pausedText("run_active", null)).toBe("Rozmowa wstrzymana: biegnie przebieg z harmonogramu.");
    expect(pausedText("budget", null)).toBe("Dzisiejszy limit rozmów wykorzystany.");
    expect(pausedText("surprise", null)).toBeNull();
  });
  it("G1/G2: error words map to busy, token rejected and the generic sentence", () => {
    expect(errorText("busy")).toBe(BUSY_TEXT);
    expect(BUSY_TEXT).toBe("Trwa inna odpowiedź modelu. Spróbuj za chwilę.");
    expect(errorText("invalid")).toBe(GENERIC_ERROR);
    expect(errorText("error")).toBe(GENERIC_ERROR);
    expect(errorText(null)).toBe(GENERIC_ERROR);
    expect(errorText("auth")).toBe(TOKEN_REJECTED);
    expect(TOKEN_REJECTED).toBe("Rozmowa niedostępna: subskrypcja odrzuciła token portalu.");
  });
  it("the announcement of an ending is the one the pane shows, reason first", () => {
    expect(endAnnouncement("error", "auth", null)).toBe(TOKEN_REJECTED);
    expect(endAnnouncement("paused", "limit", "2026-11-17T10:00:00.000Z")).toContain("(do 11:00)");
    expect(endAnnouncement("paused", null, null)).toBe("Rozmowa wstrzymana.");
    expect(endAnnouncement("done", null, null)).toBe("Odpowiedź gotowa.");
    expect(endAnnouncement("stopped", null, null)).toBe("Generowanie zatrzymane.");
    expect(endAnnouncement("interrupted", null, null)).toBe("Połączenie przerwane.");
  });
});

describe("G3: the disabled sentence per reason", () => {
  it.each([
    ["no_token", "Rozmowa niedostępna: portal nie ma dostępu do subskrypcji."],
    ["api_key", "Rozmowa niedostępna: portal ma ustawiony klucz API zamiast subskrypcji."],
    ["no_binary", "Rozmowa niedostępna: w obrazie portalu brakuje programu Claude."],
  ] as const)("%s", (reason, text) => {
    expect(stateBlock({ state: "disabled", reason })).toEqual({ title: "Rozmowa niedostępna", text });
  });
});

describe("pool copy (change.md decision 10)", () => {
  it("the thread pool sentence names the size when known", () => {
    expect(stateBlock({ state: "pool_thread", size: 200000 })).toEqual({
      title: "Pula rozmowy wykorzystana",
      text: "Ta rozmowa wykorzystała swoją pulę (200\u00a0000 tokenów). Zacznij nową rozmowę albo zwiększ pulę w Ustawieniach.",
    });
    expect(stateBlock({ state: "pool_thread", size: null })?.text).toBe(
      "Ta rozmowa wykorzystała swoją pulę. Zacznij nową rozmowę albo zwiększ pulę w Ustawieniach.",
    );
  });
  it("the day pool sentence names the size and the renewal", () => {
    expect(stateBlock({ state: "pool_day", size: 1000000, until: null })).toEqual({
      title: "Pula czatu wykorzystana",
      text: "Dzisiejsza pula czatu wykorzystana (1\u00a0000\u00a0000 tokenów). Odnowi się o północy.",
    });
  });
  it("the live frames use the same sentences", () => {
    expect(pausedText("pool_thread", null)).toBe(stateBlock({ state: "pool_thread", size: null })?.text);
    expect(pausedText("pool_day", "2026-11-17T23:00:00.000Z")).toBe(
      stateBlock({ state: "pool_day", size: null, until: "00:00" })?.text,
    );
    expect(endAnnouncement("paused", "pool_day", null)).toContain("pula czatu wykorzystana");
  });
});
