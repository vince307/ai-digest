import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { Card, LoadingState } from "@/components/reading-desk/primitives";
import { requireOwner } from "../session";
import { PAGE_TITLE } from "./copy";
import { settingsProps } from "./settings-props";
import { SettingsSections } from "./settings-sections";

/** The only reader on this page: a request-time, session-checked pass over the three stores. */
async function Settings() {
  await connection();
  await requireOwner();
  const view = settingsProps(process.env);
  return <SettingsSections view={view} />;
}

export default function SettingsPage() {
  return (
    <AppShell active="/settings" role="owner">
      <div className="mb-6">
        <p className="font-mono text-small tracking-wide text-accent uppercase">Dopasuj do swojego workflow</p>
        <h1 className="mt-1 font-display text-h1">{PAGE_TITLE}</h1>
        <p className="mt-2 text-body text-text-muted">
          Filtruj szum. Ustal model. Nadaj streszczeniom własny kierunek.
        </p>
      </div>
      <Suspense
        fallback={
          <Card>
            <LoadingState label="Wczytywanie…" />
          </Card>
        }
      >
        <Settings />
      </Suspense>
    </AppShell>
  );
}
