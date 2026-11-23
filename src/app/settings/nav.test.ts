import { describe, expect, it } from "vitest";
import { NAV_LINKS } from "@/components/reading-desk/nav";
import { GENERIC_ERROR, pausedText } from "../items/[id]/chat/status-copy";
import { RECIPIENTS_REFUSALS } from "@/core/mail/recipients";
import { SETTINGS_REFUSALS } from "@/core/settings/operations";
import { TEST_MAIL_CODES } from "@/core/settings/test-mail";
import { NEUTRAL_TEXT, formText, previewEndText, recipientsText, testMailText } from "./copy";

describe("settings nav and copy", () => {
  it("the nav has „Ustawienia” for /settings right after „Źródła”", () => {
    const labels = NAV_LINKS.map((l) => l.label);
    expect(labels.indexOf("Ustawienia")).toBe(labels.indexOf("Źródła") + 1);
    expect(NAV_LINKS.find((l) => l.label === "Ustawienia")?.href).toBe("/settings");
  });

  it("form codes map to Polish sentences and unknown ones to the neutral sentence", () => {
    expect(formText("out_of_range")).toBe("Wartość poza dozwolonym zakresem.");
    // An unknown word is neutral, never „nie udało się zapisać” (a result we cannot read is not a failed save).
    expect(formText("whatever")).toBe(NEUTRAL_TEXT);
    expect(formText("whatever")).not.toBe(formText("failed"));
  });

  it("every core refusal and result word has its own sentence, none falls to the neutral one", () => {
    const words = [
      ...SETTINGS_REFUSALS,
      "filters_saved",
      "model_saved",
      "pool_saved",
      "prompt_saved",
      "restored",
      "reset",
      "recipients_saved",
      "recipients_default",
      "busy",
      "unavailable",
      "failed",
    ];
    for (const w of words) expect(formText(w), w).not.toBe(NEUTRAL_TEXT);
    for (const w of RECIPIENTS_REFUSALS) expect(recipientsText(w), w).not.toBe(NEUTRAL_TEXT);
    for (const w of TEST_MAIL_CODES) expect(testMailText(w, ["a@b.c"]), w).not.toBe(NEUTRAL_TEXT);
  });

  it("a test mail with an unknown word is neutral and a partial send with no addresses has no dangling colon", () => {
    expect(testMailText("whatever")).toBe(NEUTRAL_TEXT);
    expect(testMailText("partial", [])).toBe("Serwer SMTP odrzucił część adresów.");
    expect(testMailText("partial", ["a@b.c", "d@e.f"])).toBe("Serwer SMTP odrzucił część adresów: a@b.c, d@e.f.");
  });

  it("preview endings reuse the chat's refusal sentences and name preview-only reasons", () => {
    expect(previewEndText("paused", "budget", null)).toBe("Dzisiejszy limit rozmów wykorzystany.");
    expect(previewEndText("paused", "run_active", null)).toContain("przebieg z harmonogramu");
    expect(previewEndText("error", "no_text", null)).toBe("Ten materiał nie ma tekstu do streszczenia.");
    expect(previewEndText("error", "auth", null)).toContain("odrzuciła token");
    // The route sends a disabled chat as an error frame: the chat's sentence, never the generic failure.
    expect(previewEndText("error", "disabled", null)).toBe(pausedText("disabled", null));
    expect(previewEndText("error", "disabled", null)).not.toBe(GENERIC_ERROR);
    expect(previewEndText("paused", "pool_day", "2026-11-17T23:00:00.000Z")).toBe(
      pausedText("pool_day", "2026-11-17T23:00:00.000Z"),
    );
    expect(previewEndText("paused", "pool_day", null)).toContain("Odnowi się o północy");
    expect(previewEndText("done", null, null)).toContain("Nic nie zostało zapisane");
  });
});
