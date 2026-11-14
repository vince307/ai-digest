// The shell of every screen behind the session (portal-theme-refresh, the owner's 2026-11-14 board): the sidebar
// navigation and the page container. From `md` up the bar sits on the left at full height; below `md` it sits above
// the content as a brand row (theme switch and „Wyloguj” on the right, always on screen) with the links wrapping under
// it — never a horizontally scrolling row. A server component; the theme switch is its only client leaf.
import type { ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { logout } from "@/app/logout";
import { AlignLeftIcon, LayoutGridIcon, LogOutIcon } from "./icons";
import { NAV_LINKS, type NavLink } from "./nav";
import { ThemeToggle } from "./theme-toggle";

const LINK_ICON: Record<NavLink["href"], (p: { className?: string }) => ReactNode> = {
  "/": LayoutGridIcon,
  "/items": AlignLeftIcon,
};

/** The brand mark: the accent tile with the digest glyph. */
export function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground"
    >
      <svg
        viewBox="0 0 24 24"
        className="size-4.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <path d="M7 5v14M11 8h8M11 12h6M11 16h4" />
      </svg>
    </span>
  );
}

export function AppShell({ active, children }: { active?: NavLink["href"]; children: ReactNode }) {
  return (
    <div className="min-h-screen md:flex">
      <nav
        aria-label="Główna nawigacja"
        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b bg-sidebar px-4 py-3 md:sticky md:top-0 md:flex md:h-screen md:w-sidebar md:shrink-0 md:flex-col md:items-stretch md:gap-6 md:border-r md:border-b-0 md:py-6"
      >
        <Link
          href="/"
          className="col-start-1 row-start-1 flex min-h-11 items-center gap-2.5 justify-self-start rounded-md px-2 font-display text-h2 font-semibold"
        >
          <BrandMark />
          AI Digest
        </Link>
        <div className="col-span-2 row-start-2 flex flex-wrap gap-1 md:flex-col">
          <span className="hidden px-3 pb-1.5 text-small tracking-wide text-text-muted uppercase md:block">Menu</span>
          {NAV_LINKS.map((link) => {
            const Icon = LINK_ICON[link.href];
            const current = active === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-md px-3 text-text-muted hover:bg-surface-raised hover:text-foreground",
                  current && "bg-nav-active font-semibold text-nav-active-foreground",
                )}
              >
                <Icon className="size-4.5 shrink-0" />
                {link.label}
              </Link>
            );
          })}
        </div>
        <div className="col-start-2 row-start-1 flex items-center gap-2 md:mt-auto md:flex-col md:items-stretch">
          <ThemeToggle className="md:w-full" />
          <form action={logout} className="md:w-full">
            <Button
              type="submit"
              variant="outline"
              className="h-11 justify-start gap-3 bg-transparent text-text-muted md:w-full"
            >
              <LogOutIcon className="hidden size-4.5 shrink-0 md:block" />
              Wyloguj
            </Button>
          </form>
        </div>
      </nav>
      <main className="mx-auto w-full max-w-page min-w-0 flex-1 px-4 py-8 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
