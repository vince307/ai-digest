import Link from "next/link";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, EmptyState } from "@/components/reading-desk/primitives";
import { shellRole } from "../session";

/**
 * The not-found screen of the item route. DESIGN-GAP 7: the kit has no 404 copy; „Nie ma takiego materiału” and
 * the back link are chosen here (change.md). Used by `items/[id]/not-found.tsx` (the safety net for an item that
 * vanished after the proxy's check; status 200 under Cache Components) and by the root `not-found.tsx` when the proxy
 * rewrote to a path no route matches (status 404).
 */
export async function ItemNotFound() {
  const role = await shellRole();
  return (
    <>
      <meta name="robots" content="noindex" />
      <AppShell active="/items" role={role}>
        <Card>
          <EmptyState
            title="Nie ma takiego materiału"
            description="Ten materiał nie istnieje albo nie jest jeszcze na liście."
            action={
              <Link href="/items" className="inline-flex min-h-11 items-center text-small underline underline-offset-4">
                ← Materiały
              </Link>
            }
          />
        </Card>
      </AppShell>
    </>
  );
}
