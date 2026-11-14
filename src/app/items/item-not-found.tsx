import Link from "next/link";
import { NAV_LINKS } from "@/components/reading-desk/nav";
import { EmptyState } from "@/components/reading-desk/primitives";
import { TopNav } from "@/components/reading-desk/top-nav";
import { Button } from "@/components/ui/button";
import { logout } from "../logout";

/**
 * The not-found screen of the item route. DESIGN-GAP 7: the kit has no 404 copy; „Nie ma takiego materiału” and
 * the back link are chosen here (change.md). Used by `items/[id]/not-found.tsx` (the safety net for an item that
 * vanished after the proxy's check; status 200 under Cache Components) and by the root `not-found.tsx` when the proxy
 * rewrote to a path no route matches (status 404).
 */
export function ItemNotFound() {
  return (
    <>
      <meta name="robots" content="noindex" />
      <TopNav
        active="/items"
        links={NAV_LINKS}
        end={
          <form action={logout}>
            <Button type="submit" variant="ghost" size="sm" className="h-11">
              Wyloguj
            </Button>
          </form>
        }
      />
      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        <EmptyState
          title="Nie ma takiego materiału"
          description="Ten materiał nie istnieje albo nie jest jeszcze na liście."
          action={
            <Link href="/items" className="inline-flex min-h-11 items-center text-small underline underline-offset-4">
              ← Materiały
            </Link>
          }
        />
      </main>
    </>
  );
}
