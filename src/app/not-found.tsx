import { Suspense } from "react";
import { headers } from "next/headers";
import { ItemNotFound } from "./items/item-not-found";
import { ITEM_MISSING_HEADER } from "../core/status/item-route";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, EmptyState } from "@/components/reading-desk/primitives";

async function Missing() {
  const item = (await headers()).get(ITEM_MISSING_HEADER) === "1";
  if (item) return <ItemNotFound />;
  // DESIGN-GAP 7: the kit has no 404 copy; this generic line is chosen here (change.md).
  return (
    <AppShell>
      <Card>
        <EmptyState title="Nie ma takiej strony" description="Ten adres nie istnieje w portalu." />
      </Card>
    </AppShell>
  );
}

export default function NotFound() {
  return (
    <Suspense fallback={null}>
      <Missing />
    </Suspense>
  );
}
