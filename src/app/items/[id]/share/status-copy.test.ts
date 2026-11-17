import { describe, expect, it } from "vitest";
import {
  DRAFT_NOT_SAVED,
  endText,
  lostSendText,
  partialSentence,
  PARTIAL_AFTER_REFRESH,
  SEND_FAILED,
  SEND_RUNNING,
  sendProblem,
} from "./status-copy";
import { TOKEN_REJECTED } from "../chat/status-copy";

describe("share copy", () => {
  it("names the partial send with the counts and the refused list", () => {
    expect(partialSentence(1, 2, ["a@e2e.invalid"])).toBe(
      "Przekazano do wysyłki do 1 z 2 adresów. Serwer odrzucił: a@e2e.invalid.",
    );
    expect(partialSentence(2, 4, ["a@x.pl", "b@x.pl"])).toContain("Serwer odrzucił: a@x.pl, b@x.pl.");
    expect(PARTIAL_AFTER_REFRESH).toBe("Serwer odrzucił część adresów.");
  });
  it("keeps the draft-not-saved sentence", () => {
    expect(DRAFT_NOT_SAVED).toBe("Nie zapisano szkicu. Zmiany są tylko w tej karcie.");
  });
  it("says the token was rejected for an auth ending, like the chat", () => {
    expect(endText("error", "auth")).toBe(TOKEN_REJECTED);
    expect(endText("paused", "limit")).toBe("Notatka wstrzymana: limit subskrypcji.");
    expect(endText("error", "weird")).toBe("Nie udało się przygotować notatki.");
  });
  it("gives the lost send action its own state per stored row", () => {
    expect(lostSendText("draft")).toBe(SEND_FAILED);
    expect(lostSendText("sending")).toBe(SEND_RUNNING);
    expect(lostSendText("uncertain")).toBeNull();
    expect(lostSendText("sent")).toBeNull();
    expect(lostSendText(undefined)).toBeNull();
  });
  it("answers a problem for unavailable like a failed send and none for a partial", () => {
    expect(sendProblem({ status: "unavailable" })).toBe(SEND_FAILED);
    expect(sendProblem({ status: "failed" })).toBe(SEND_FAILED);
    expect(sendProblem({ status: "partial", messageId: "m", accepted: 1, total: 2, rejected: ["x"] })).toBeNull();
  });
});

describe("share pool copy", () => {
  it("the day pool ends a generation with the pool sentence, the thread pool too", () => {
    expect(endText("error", "pool_day")).toBe(
      "Notatka wstrzymana: dzisiejsza pula czatu wykorzystana. Odnowi się o północy.",
    );
    expect(endText("error", "pool_thread")).toBe("Notatka wstrzymana: pula tej rozmowy wykorzystana.");
  });
});
