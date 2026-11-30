import { describe, expect, it } from "vitest";
import { NOTE_MAX, TESTER_COPY, TESTER_ENDPOINT, messageFor, statusFor, testerBody } from "./tester-request";
import { NOTE_MAX as DOOR_NOTE_MAX } from "../core/tester/door";

describe("tester-request", () => {
  it("posts to the one route and keeps the door's note limit", () => {
    expect(TESTER_ENDPOINT).toBe("/api/tester-request");
    expect(NOTE_MAX).toBe(DOOR_NOTE_MAX);
  });

  it("maps the answers to states", () => {
    expect(statusFor(202)).toBe("sent");
    expect(statusFor(400)).toBe("invalid");
    expect(statusFor(429)).toBe("limit");
    for (const s of [0, 403, 413, 415, 500, 502, 503]) expect(statusFor(s)).toBe("error");
  });

  it("builds the JSON body with the honeypot, a trimmed address and the raw note", () => {
    expect(JSON.parse(testerBody("  a@b.pl ", "cześć\nmiło", true, ""))).toEqual({
      email: "a@b.pl",
      note: "cześć\nmiło",
      consent: true,
      website: "",
    });
  });

  it("keeps the copy clear of the newsletter form's locators and words", () => {
    expect(TESTER_COPY.addressLabel.toLowerCase()).not.toContain("twój adres e-mail");
    expect(TESTER_COPY.submit).not.toMatch(/Zapisz mnie/);
    for (const text of Object.values(TESTER_COPY)) expect(text).not.toContain("Zgłoszenie przyjęte");
  });

  it("names the owner's inbox as plain text in the limit and error lines", () => {
    expect(messageFor("limit")).toContain("hello@ariom.cloud");
    expect(messageFor("error")).toContain("hello@ariom.cloud");
    expect(TESTER_COPY.noscript).toContain("hello@ariom.cloud");
  });

  it("has a line for every state", () => {
    for (const s of ["sent", "invalid", "limit", "error"] as const) expect(messageFor(s).length).toBeGreaterThan(0);
  });
});
