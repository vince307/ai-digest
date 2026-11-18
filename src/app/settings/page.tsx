import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/reading-desk/app-shell";
import { EmptyState, Card, LoadingState } from "@/components/reading-desk/primitives";
import { requireSession } from "../session";
import { UNAVAILABLE_TEXT, PAGE_TITLE, POOL_TITLE, RECIPIENTS_TITLE } from "./copy";
import { FiltersForm } from "./filters-form";
import { ModelForm } from "./model-form";
import { PoolForm } from "./pool-form";
import { RecipientsForm } from "./recipients-form";
import { PromptEditor } from "./prompt-editor";
import { settingsProps } from "./settings-props";

// DESIGN-GAP: the board has no settings screen. The kit's only hint (designs/DESIGN.md § Settings) is a sticky 176 px
// section index at 1024 px and up, labels above controls, a full-width monospace editor: the sections here are
// Adresy digestu (G1), Filtry, Model, Pula and the two Prompty, chosen by this run (change.md DESIGN-GAP S-07 layout).
const SECTIONS = [
  { id: "recipients", label: RECIPIENTS_TITLE },
  { id: "filters", label: "Filtry" },
  { id: "model", label: "Model" },
  { id: "pool", label: POOL_TITLE },
  { id: "prompt-summarise", label: "Prompt filmów" },
  { id: "prompt-summarise-post", label: "Prompt wpisów" },
] as const;

function Unavailable() {
  return <EmptyState title="Niedostępne" description={UNAVAILABLE_TEXT} />;
}

/** The only reader on this page: a request-time, session-checked pass over the three stores. */
async function Settings() {
  await connection();
  await requireSession();
  const view = settingsProps(process.env);
  const [videoPrompt, postPrompt] = view.prompts;
  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <nav aria-label="Sekcje ustawień" className="lg:sticky lg:top-6 lg:w-section-index lg:shrink-0">
        <ul className="flex flex-wrap gap-x-4 lg:flex-col">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="inline-flex min-h-11 items-center text-small underline underline-offset-4"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1 space-y-6">
        <Card title={RECIPIENTS_TITLE} id="recipients">
          {view.recipients.state === "ok" ? <RecipientsForm view={view.recipients} /> : <Unavailable />}
        </Card>
        <Card title="Filtry" id="filters">
          {view.filters.state === "ok" ? <FiltersForm filters={view.filters} /> : <Unavailable />}
        </Card>
        <Card title="Model" id="model">
          {view.model.state === "ok" ? <ModelForm model={view.model} /> : <Unavailable />}
        </Card>
        <Card title={POOL_TITLE} id="pool">
          {view.pool.state === "ok" ? <PoolForm pool={view.pool} /> : <Unavailable />}
        </Card>
        {[videoPrompt!, postPrompt!].map((p) => (
          <Card
            key={p.kind}
            title={p.kind === "summarise" ? "Prompt streszczania filmów" : "Prompt streszczania wpisów"}
            id={`prompt-${p.kind}`}
          >
            {p.state === "ok" ? <PromptEditor view={p} /> : <Unavailable />}
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <AppShell active="/settings">
      <div className="mb-6">
        <h1 className="font-display text-h1">{PAGE_TITLE}</h1>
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
