// Copied from the Reading Desk kit (designs/src/components/reading-desk/top-nav.tsx) with two changes:
// - the links are the caller's (the portal has one screen so far: „Przegląd”), typed here instead of `appNavigation`;
// - `end` is a right-end slot of the nav row for the „Wyloguj” form (change.md DESIGN-GAP 8: the kit has no sign-out control).
import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export interface NavLink {
  href: string;
  label: string;
}

export function ReadingDeskMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={cn("size-8 shrink-0", className)} fill="none">
      <path d="M7 5v22M12 8h13M12 15h10M12 22h7" stroke="currentColor" strokeWidth="2" />
      <path d="M7 5v8" stroke="var(--accent)" strokeWidth="3" />
    </svg>
  );
}

export function TopNav({ active, links, end }: { active: string; links: [NavLink, ...NavLink[]]; end?: ReactNode }) {
  return (
    <header className="border-b">
      <nav
        aria-label="Główna nawigacja"
        className="mx-auto flex max-w-[1440px] items-center gap-8 overflow-x-auto px-4 sm:px-6 lg:px-8"
      >
        <Link href={links[0].href} className="flex shrink-0 items-center gap-2 py-4 font-display text-h2">
          <ReadingDeskMark />
          AI Digest
        </Link>
        <div className="flex items-stretch gap-6">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active === link.href ? "page" : undefined}
              className={cn(
                "border-b-2 border-transparent py-5 text-small whitespace-nowrap text-text-muted",
                active === link.href && "border-accent text-foreground",
              )}
            >
              {link.label}
            </Link>
          ))}
        </div>
        {end && <div className="ml-auto shrink-0">{end}</div>}
      </nav>
    </header>
  );
}
