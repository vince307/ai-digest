export interface NavLink {
  href: "/" | "/items" | "/sources";
  label: string;
}

// The screens behind the session that the shell links to (portal-theme-refresh: the sidebar of the owner's board).
export const NAV_LINKS: readonly NavLink[] = [
  { href: "/", label: "Przegląd" },
  { href: "/items", label: "Materiały" },
  // DESIGN-GAP: the kit and the board have no sources screen; the route and the label are chosen here (change.md DESIGN-GAP 10).
  { href: "/sources", label: "Źródła" },
];
