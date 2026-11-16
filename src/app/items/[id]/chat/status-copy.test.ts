import { describe, expect, it } from "vitest";
import { statusLine, STREAMING_LABEL } from "./status-copy";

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
});
