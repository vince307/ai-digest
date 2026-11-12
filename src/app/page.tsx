// DESIGN-GAP: designs/docs/SCREENS.md has no empty root page view; this shows only the mark and the wordmark.
export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center gap-3 bg-background text-foreground">
      {/* eslint-disable-next-line @next/next/no-img-element -- static kit SVG, no optimisation needed */}
      <img src="/reading-desk-mark.svg" alt="" width={32} height={32} />
      <span className="font-display text-3xl">AI Digest</span>
    </main>
  );
}
