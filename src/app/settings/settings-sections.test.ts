import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UNAVAILABLE_TEXT } from "./copy";
import { SettingsSections } from "./settings-sections";
import type { SettingsPageView } from "./types";

const bounds = { minDurationSec: [0, 1], maxAgeDays: [0, 1] } as [number, number][] & never;
const prompt = (kind: "summarise" | "summarise-post", state: "ok" | "unavailable") =>
  ({
    state,
    kind,
    text: "",
    activeId: "default",
    versions: [],
    maxChars: 1,
    candidates: [],
    model: "m",
    models: ["m"],
  }) as never;

const view = (state: "ok" | "unavailable"): SettingsPageView =>
  ({
    filters: { state, minDurationSec: 60, maxAgeDays: 7, bounds },
    model: { state, current: "m", source: "image", options: [{ id: "m", isDefault: true }] },
    prompts: [prompt("summarise", "unavailable"), prompt("summarise-post", "unavailable")],
    pool: { state: "unavailable", thread: 1, day: 1, source: "default", bounds: {}, today: null },
    recipients: { state: "unavailable", source: "data", text: "", count: 0, max: 10, testCap: 3 },
    subscribers: { state, confirmed: 3, pending: 2, limit: 50 },
  }) as unknown as SettingsPageView;

const render = (v: SettingsPageView) => renderToStaticMarkup(createElement(SettingsSections, { view: v }));
const count = (html: string, s: string) => html.split(s).length - 1;

describe("SettingsSections", () => {
  it("every unavailable section shows „Niedostępne” and the reason, seven times", () => {
    const html = render(view("unavailable"));
    expect(count(html, "Niedostępne</")).toBe(7);
    expect(count(html, UNAVAILABLE_TEXT)).toBe(7);
  });

  it("readable filters and model drop two of the unavailable cards", () => {
    const html = render(view("ok"));
    expect(count(html, UNAVAILABLE_TEXT)).toBe(4);
    expect(html).toContain("Domyślny");
  });

  it("section 07 shows the counts and the limit, no address list, and the index has seven entries", () => {
    const html = render(view("ok"));
    expect(html).toContain("Potwierdzeni");
    expect(html).toContain("Oczekujący");
    expect(html).toContain("limit 50");
    expect(html).toContain('href="#subscribers"');
    expect(count(html, 'href="#')).toBe(7);
    expect(html).not.toContain("@");
  });
});
