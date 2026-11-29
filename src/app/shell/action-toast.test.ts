import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// `AppShell` imports the `logout` Server Action module (session, database); the render test needs neither.
vi.mock("@/app/logout", () => ({ logout: async () => {} }));

const { AppShell } = await import("@/components/reading-desk/app-shell");

const TOAST = /<div role="status" aria-live="polite" aria-atomic="true" aria-label="Wynik akcji"[^>]*>(.*?)<\/div>/g;

describe("the action toast in AppShell", () => {
  for (const role of ["owner", "guest"] as const) {
    it(`renders one empty region named „Wynik akcji” after <main> for ${role}`, () => {
      const html = renderToString(createElement(AppShell, { role } as never, createElement("p", null, "treść")));
      const found = [...html.matchAll(TOAST)];
      expect(found).toHaveLength(1);
      expect(found[0]![1]).toBe("");
      expect(html.indexOf("Wynik akcji")).toBeGreaterThan(html.indexOf("</main>"));
    });
  }

  it("is a sibling of main with no pointer events and a token shadow", () => {
    const src = readFileSync(new URL("../../components/reading-desk/action-message.tsx", import.meta.url), "utf8");
    expect(src).toContain("pointer-events-none");
    expect(src).toContain("shadow-toast");
  });
});
