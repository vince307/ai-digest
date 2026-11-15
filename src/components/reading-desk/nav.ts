export interface NavLink {
  href: "/" | "/items";
  label: string;
}

// The screens behind the session that the shell links to (portal-theme-refresh: the sidebar of the owner's board).
export const NAV_LINKS: readonly NavLink[] = [
  { href: "/", label: "Przegląd" },
  { href: "/items", label: "Materiały" },
];
