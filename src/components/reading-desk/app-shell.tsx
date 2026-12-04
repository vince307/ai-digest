// The shell of every screen behind the session (Signal, owner decision 2026-11-22): the sidebar navigation and the page
// container. From `nav` (800 px) up the bar sits on the left at full height, 190 px wide until `wide` (1150 px), then
// 224 px; below `nav` it is a top bar: the brand on the left, the theme switch and „Wyloguj” on the right (always on
// screen), the links in one horizontally scrolling row under them. A skip link comes first. A server component; the
// theme switch and the action-message provider (the page's one toast, after `<main>`) are its client leaves.
import type { ReactNode } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { logout } from "@/app/logout";
import { AlignLeftIcon, LayoutGridIcon, ListIcon, LogOutIcon, SlidersIcon, UsersIcon } from "./icons";
import type { Role } from "../../core/portal/roles";
import { navLinks, type NavLink } from "./nav";
import { ThemeToggle } from "./theme-toggle";
import { BrandMark } from "./brand-mark";
import { ActionMessageProvider } from "./action-message";

const LINK_ICON: Record<NavLink["href"], (p: { className?: string }) => ReactNode> = {
  "/": LayoutGridIcon,
  "/items": AlignLeftIcon,
  "/sources": ListIcon,
  "/guests": UsersIcon,
  "/settings": SlidersIcon,
};

// `role` is required: every page passes the role its own session guard decided, so the nav never has to be guessed or
// streamed (guest-access plan-review F5). `null` is only for the Suspense fallback of a reader page, whose role is not
// known until its guard has run: the shell (skip link, brand, theme switch, „Wyloguj”) without links, never a guessed set.
export function AppShell({
  active,
  role,
  children,
}: {
  active?: NavLink["href"];
  role: Role | null;
  children: ReactNode;
}) {
  return (
    <ActionMessageProvider>
      <div className="min-h-screen nav:flex">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-sm focus:bg-accent focus:px-3 focus:py-2.5 focus:text-accent-foreground"
        >
          Przejdź do treści
        </a>
        <nav
          aria-label="Główna nawigacja"
          className="border-b bg-sidebar nav:w-sidebar-narrow nav:shrink-0 nav:border-r nav:border-b-0 wide:w-sidebar"
        >
          {/* The nav element is the full-height column (its background runs the whole page); the content sticks to the
            viewport and scrolls on its own when a short window cannot hold it. */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 nav:sticky nav:top-0 nav:h-dvh nav:flex-col nav:flex-nowrap nav:items-stretch nav:gap-0 nav:overflow-y-auto nav:px-4 nav:pt-7 nav:pb-5">
            <Link
              href="/"
              className="flex min-h-11 items-center gap-2.5 rounded-md px-2 font-display text-h2 font-semibold"
            >
              <BrandMark />
              AI Digest
            </Link>
            <div className="order-3 flex w-full gap-1 overflow-x-auto nav:order-none nav:mt-10 nav:flex-col nav:overflow-visible">
              <span className="hidden px-3 pb-3 font-mono text-xs tracking-widest whitespace-nowrap text-text-muted nav:block">
                TWOJA PRZESTRZEŃ
              </span>
              {(role === null ? [] : navLinks(role)).map((link) => {
                const Icon = LINK_ICON[link.href];
                const current = active === link.href;
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "relative flex min-h-11 shrink-0 items-center gap-3 rounded-md px-3 whitespace-nowrap text-text-muted hover:bg-surface-raised hover:text-foreground",
                      current &&
                        "bg-nav-active font-semibold text-nav-active-foreground before:absolute before:left-0 before:h-4 before:w-0.75 before:rounded-sm before:bg-accent max-nav:before:hidden",
                    )}
                  >
                    <Icon className="hidden size-4.5 shrink-0 nav:block" />
                    {link.label}
                  </Link>
                );
              })}
            </div>
            <div className="ml-auto flex items-center gap-2 nav:mt-auto nav:ml-0 nav:flex-col nav:items-stretch nav:gap-1">
              <ThemeToggle className="nav:w-full" />
              <form action={logout} className="nav:w-full">
                <Button type="submit" variant="ghost" className="h-11 justify-start gap-3 bg-transparent nav:w-full">
                  <LogOutIcon className="hidden size-4.5 shrink-0 nav:block" />
                  Wyloguj
                </Button>
              </form>
            </div>
          </div>
        </nav>
        <main id="main" className="mx-auto w-full max-w-page min-w-0 flex-1 px-4 py-8 nav:px-7 wide:px-11">
          {children}
        </main>
      </div>
    </ActionMessageProvider>
  );
}
