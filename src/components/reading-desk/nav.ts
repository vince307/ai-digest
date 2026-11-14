import type { NavLink } from "./top-nav";

// DESIGN-GAP: the kit's `appNavigation` lists five entries; only the screens that exist are linked (change.md
// DESIGN-GAP 8 of S-02, extended with „Materiały”).
export const NAV_LINKS: [NavLink, ...NavLink[]] = [
  { href: "/", label: "Przegląd" },
  { href: "/items", label: "Materiały" },
];
