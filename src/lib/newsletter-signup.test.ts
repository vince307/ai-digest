import { describe, expect, it } from "vitest";
import { SIGNUP_COPY, messageFor, signupBody, statusFor } from "./newsletter-signup";

describe("newsletter-signup", () => {
  it("builds the JSON body with the honeypot and a trimmed address", () => {
    expect(JSON.parse(signupBody("  a@b.pl ", true, ""))).toEqual({ email: "a@b.pl", consent: true, website: "" });
  });

  it("maps route statuses to states", () => {
    expect(statusFor(202)).toBe("sent");
    expect(statusFor(400)).toBe("invalid");
    expect(statusFor(429)).toBe("limit");
    for (const s of [403, 413, 415, 500, 503, 308]) expect(statusFor(s)).toBe("error");
  });

  it("has a Polish line per state and the kit words", () => {
    expect(messageFor("sent")).toBe("Zgłoszenie przyjęte. Sprawdź skrzynkę i potwierdź zapis.");
    expect(messageFor("error")).toBe("Nie udało się wysłać zgłoszenia. Spróbuj ponownie za chwilę.");
    expect(messageFor("limit")).toBe(SIGNUP_COPY.limit);
    expect(messageFor("invalid")).toBe(SIGNUP_COPY.invalid);
    expect(SIGNUP_COPY.sending).toBe("Wysyłanie zgłoszenia…");
  });
});
