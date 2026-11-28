export interface NavLink {
  href: "/" | "/items" | "/sources" | "/settings";
  label: string;
}

// The screens behind the session that the shell links to (portal-theme-refresh: the sidebar of the owner's board).
export const NAV_LINKS: readonly NavLink[] = [
  { href: "/", label: "Przegląd" },
  { href: "/items", label: "Materiały" },
  // DESIGN-GAP: the kit and the board have no sources screen; the route and the label are chosen here (change.md DESIGN-GAP 10).
  { href: "/sources", label: "Źródła" },
  // DESIGN-GAP: the board has no settings screen; the kit's nav label „Ustawienia” is used, the route is chosen here (change.md DESIGN-GAP S-07).
  { href: "/settings", label: "Ustawienia" },
];

export type NavRole = "owner" | "guest";

// DESIGN-GAP 5 (guest-access): the kit has no guest view; a guest sees „Materiały” only, the one screen they may use.
export function navLinks(role: NavRole): readonly NavLink[] {
  return role === "owner" ? NAV_LINKS : NAV_LINKS.filter((l) => l.href === "/items");
}
