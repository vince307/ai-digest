import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { DemoStrip } from "@/components/reading-desk/demo-strip";
import { requireViewer } from "../session";
import { contactsProps, guestsProps } from "./guests-props";
import { GuestsView } from "./guests-view";

/** The only reader on this page: a request-time, viewer-checked pass over the guest store; a demo visitor gets example rows and never the store. */
async function Guests() {
  await connection();
  const { role } = await requireViewer();
  const demo = role === "demo";
  return (
    <>
      {demo && <DemoStrip />}
      <GuestsView
        list={guestsProps(process.env, new Date(), role)}
        contacts={contactsProps(process.env, role)}
        readOnly={demo}
      />
    </>
  );
}

// DESIGN-GAP 2 (guest-access): the kit has no guests screen; the route, the heading copy and the composition of
// /sources are the plan's proposal.
export default function GuestsPage() {
  return (
    <AppShell active="/guests" role="owner">
      <div className="mb-6">
        <p className="font-mono text-small tracking-wide text-accent uppercase">Czytelnicy spoza twojego konta</p>
        <h1 className="mt-1 font-display text-h1">Goście</h1>
        <p className="mt-2 text-body text-text-muted">
          Zaproś osoby, które mogą czytać materiały. Czatu i ustawień nie zobaczą.
        </p>
      </div>
      <Suspense
        fallback={
          <Card>
            <LoadingState label="Wczytywanie…" />
          </Card>
        }
      >
        <Guests />
      </Suspense>
    </AppShell>
  );
}
