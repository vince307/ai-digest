import { describe, expect, it } from "vitest";
import { NAV_LINKS, navLinks } from "@/components/reading-desk/nav";

describe("navLinks(role)", () => {
  it("the owner gets today's four links in today's order", () => {
    expect(navLinks("owner").map((l) => l.label)).toEqual(["Przegląd", "Materiały", "Źródła", "Ustawienia", "Goście"]);
    expect(navLinks("owner")).toEqual([...NAV_LINKS]);
  });

  it("a guest gets Materiały only", () => {
    expect(navLinks("guest")).toEqual([{ href: "/items", label: "Materiały" }]);
  });

  it("a demo visitor gets the owner's five links (each is a read-only view for them)", () => {
    expect(navLinks("demo")).toEqual([...NAV_LINKS]);
  });
});
