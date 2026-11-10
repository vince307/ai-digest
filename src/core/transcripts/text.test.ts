import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rollingVtt } from "./doc-shaped-samples";
import { formatTimestamp, parseVtt, pickTrack } from "./text";

describe("formatTimestamp", () => {
  it("pads minutes and seconds, floors fractions, adds hours from one hour", () => {
    expect(formatTimestamp(0)).toBe("00:00");
    expect(formatTimestamp(59.9)).toBe("00:59");
    expect(formatTimestamp(3600)).toBe("1:00:00");
    expect(formatTimestamp(3671)).toBe("1:01:11");
  });
});

describe("pickTrack", () => {
  it("prefers the base of the known audio language, first listed", () => {
    const tracks = [{ languageCode: "pl" }, { languageCode: "en", kind: undefined }, { languageCode: "en", kind: "asr" }];
    expect(pickTrack(tracks, "en-US")).toEqual({ languageCode: "en", kind: undefined });
  });

  it("known language absent: the asr track's language", () => {
    expect(pickTrack([{ languageCode: "en" }, { languageCode: "de", kind: "asr" }], "pl")?.languageCode).toBe("de");
  });

  it("no audio language: the asr track beats the first listed", () => {
    expect(pickTrack([{ languageCode: "en" }, { languageCode: "pl", kind: "asr" }], null)?.languageCode).toBe("pl");
  });

  it("no asr track and no match: the first track; no tracks: undefined", () => {
    expect(pickTrack([{ languageCode: "fr" }, { languageCode: "it" }], "pl")?.languageCode).toBe("fr");
    expect(pickTrack([], "pl")).toBeUndefined();
  });
});

describe("parseVtt", () => {
  it("a rolling VTT yields each caption line once, stamped with its first cue", () => {
    const lines = parseVtt(rollingVtt());
    expect(lines).toEqual([
      { start: 1, text: "alfa beta" },
      { start: 3.01, text: "gamma delta" },
      { start: 5.01, text: "epsilon" },
    ]);
  });

  it("the recorded manual en VTT: tags and header gone, first line stamped at its cue", () => {
    const vtt = readFileSync(new URL("./recordings/ytdlp-ok-en.vtt", import.meta.url), "utf8");
    const lines = parseVtt(vtt);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines[0].start).toBeCloseTo(1.2, 3);
    expect(lines.every((l) => l.text && !/[<>]|-->|WEBVTT/.test(l.text))).toBe(true);
  });
});
