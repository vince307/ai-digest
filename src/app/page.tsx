import { Button } from "@/components/ui/button";
import { logout } from "./logout";

// DESIGN-GAP: designs/docs/SCREENS.md has no empty root page view; this shows only the mark, the wordmark and the sign-out button.
// DESIGN-GAP: the kit has no sign-out control; a ghost „Wyloguj” button top-right is chosen here (change.md DESIGN-GAP 6).
export default function Home() {
  return (
    <main className="relative flex min-h-screen items-center justify-center gap-3 bg-background text-foreground">
      <form action={logout} className="absolute top-4 right-4">
        <Button type="submit" variant="ghost" size="sm">
          Wyloguj
        </Button>
      </form>
      {/* eslint-disable-next-line @next/next/no-img-element -- static kit SVG, no optimisation needed */}
      <img src="/reading-desk-mark.svg" alt="" width={32} height={32} />
      <span className="font-display text-3xl">AI Digest</span>
    </main>
  );
}
