import { describe, expect, it } from "vitest";
import { DEMO_COPY, DEMO_ENDPOINT, demoBody, messageFor, statusFor } from "./demo-request";

describe("demo-request", () => {
  it("posts to the one route", () => {
    expect(DEMO_ENDPOINT).toBe("/api/demo/request");
  });

  it("maps the answers to states: 202 sent, 429 full, 400 invalid, anything else error", () => {
    expect(statusFor(202)).toBe("sent");
    expect(statusFor(429)).toBe("full");
    expect(statusFor(400)).toBe("invalid");
    for (const s of [0, 403, 404, 413, 415, 500, 502, 503]) expect(statusFor(s)).toBe("error");
  });

  it("carries the PRD strings for the sent and the full state", () => {
    expect(messageFor("full")).toBe("Demo chwilowo pełne, spróbuj jutro");
    expect(messageFor("sent")).toBe("Sprawdź skrzynkę — link działa 15 minut.");
  });

  it("names the controller, the 12-month retention and the removal on request in the consent", () => {
    expect(DEMO_COPY.consent).toContain("ARIOM");
    expect(DEMO_COPY.consent).toContain("hello@ariom.cloud");
    expect(DEMO_COPY.consent).toContain("12 miesięcy od ostatniego wejścia");
    expect(DEMO_COPY.consent).toContain("poprosić o usunięcie adresu");
  });

  it("builds the JSON body with the honeypot and a trimmed address", () => {
    expect(JSON.parse(demoBody("  a@b.pl ", true, ""))).toEqual({ email: "a@b.pl", consent: true, website: "" });
  });

  it("has a line for every state and keeps the heading", () => {
    for (const s of ["sent", "full", "invalid", "error"] as const) expect(messageFor(s).length).toBeGreaterThan(0);
    expect(DEMO_COPY.heading).toBe("Wypróbuj demo");
  });
});
