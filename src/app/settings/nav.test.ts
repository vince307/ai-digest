import { describe, expect, it } from "vitest";
import { NAV_LINKS } from "@/components/reading-desk/nav";
import { GENERIC_ERROR, pausedText } from "../items/[id]/chat/status-copy";
import { formText, previewEndText } from "./copy";

describe("settings nav and copy", () => {
  it("the nav has „Ustawienia” for /settings right after „Źródła”", () => {
    const labels = NAV_LINKS.map((l) => l.label);
    expect(labels.indexOf("Ustawienia")).toBe(labels.indexOf("Źródła") + 1);
    expect(NAV_LINKS.find((l) => l.label === "Ustawienia")?.href).toBe("/settings");
  });

  it("form codes map to Polish sentences and unknown ones to the failure sentence", () => {
    expect(formText("out_of_range")).toBe("Wartość poza dozwolonym zakresem.");
    expect(formText("whatever")).toBe(formText("failed"));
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
