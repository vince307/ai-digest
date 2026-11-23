"use client";

import Link from "next/link";
import { ErrorView } from "@/components/reading-desk/error-view";

/**
 * The error boundary of every route segment (copy and DESIGN-GAP 8 notes: `ErrorView`). No `AppShell`: an error on
 * `/login` must not show the navigation. The root boundary also covers the static landing.
 */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <ErrorView
      error={error}
      kind="boundary"
      retry={retry}
      homeLink={
        <Link href="/" className="inline-flex min-h-11 items-center text-small underline underline-offset-4">
          Przegląd
        </Link>
      }
    />
  );
}
