import { Suspense } from "react";
import { headers } from "next/headers";
import { ItemNotFound } from "./items/item-not-found";
import { ITEM_MISSING_HEADER } from "../core/status/item-route";
import { NAV_LINKS } from "@/components/reading-desk/nav";
import { EmptyState } from "@/components/reading-desk/primitives";
import { TopNav } from "@/components/reading-desk/top-nav";

async function Missing() {
  const item = (await headers()).get(ITEM_MISSING_HEADER) === "1";
  if (item) return <ItemNotFound />;
  // DESIGN-GAP 7: the kit has no 404 copy; this generic line is chosen here (change.md).
  return (
    <>
      <TopNav active="/" links={NAV_LINKS} />
      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        <EmptyState title="Nie ma takiej strony" description="Ten adres nie istnieje w portalu." />
      </main>
    </>
  );
}

export default function NotFound() {
  return (
    <Suspense fallback={null}>
      <Missing />
    </Suspense>
  );
}
