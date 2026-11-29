import { EmptyState, Card } from "@/components/reading-desk/primitives";
import { UNAVAILABLE_TEXT, POOL_TITLE, RECIPIENTS_TITLE, SUBSCRIBERS_TITLE } from "./copy";
import { SubscribersSection } from "./subscribers-section";
import { FiltersForm } from "./filters-form";
import { ModelForm } from "./model-form";
import { PoolForm } from "./pool-form";
import { RecipientsForm } from "./recipients-form";
import { PromptEditor } from "./prompt-editor";
import type { SettingsPageView } from "./types";

// DESIGN-GAP: the Signal package draws three sections; the production page has six (Adresy digestu is
// production-only, Pula czatu and the second prompt too), so the index keeps seven entries (the newsletter card is 07), numbered 01-07 like the
// section cards (change.md DESIGN-GAP S-07 layout).
const SECTIONS = [
  { id: "recipients", label: RECIPIENTS_TITLE },
  { id: "filters", label: "Filtry" },
  { id: "model", label: "Model" },
  { id: "pool", label: POOL_TITLE },
  { id: "prompt-summarise", label: "Prompt filmów" },
  { id: "prompt-summarise-post", label: "Prompt wpisów" },
  { id: "subscribers", label: SUBSCRIBERS_TITLE },
] as const;

function Unavailable() {
  return <EmptyState title="Niedostępne" description={UNAVAILABLE_TEXT} />;
}

/** The section index and cards over an already-read view; the page reads, this renders (so a test can pin the degraded states). */
export function SettingsSections({ view }: { view: SettingsPageView }) {
  const [videoPrompt, postPrompt] = view.prompts;
  return (
    <div className="flex flex-col gap-5 nav:flex-row nav:items-start wide:gap-8">
      <nav
        aria-label="Sekcje ustawień"
        className="nav:sticky nav:top-6 nav:max-h-dvh nav:w-section-index-narrow nav:shrink-0 nav:overflow-y-auto wide:w-section-index"
      >
        <ul className="flex gap-1.5 overflow-x-auto whitespace-nowrap nav:flex-col nav:overflow-visible">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="inline-flex min-h-11 items-center rounded-sm px-3 py-2.5 text-small text-text-muted hover:bg-watch-background hover:text-accent focus-visible:bg-watch-background focus-visible:text-accent"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 flex-1 space-y-5">
        <Card title={RECIPIENTS_TITLE} id="recipients" kicker="01">
          {view.recipients.state === "ok" ? <RecipientsForm view={view.recipients} /> : <Unavailable />}
        </Card>
        <Card title="Filtry materiałów" id="filters" kicker="02">
          {view.filters.state === "ok" ? <FiltersForm filters={view.filters} /> : <Unavailable />}
        </Card>
        <Card
          title="Model streszczeń"
          id="model"
          kicker="03"
          aside={
            view.model.state === "ok" && view.model.source === "image" ? (
              <span className="rounded-sm border px-2 py-0.5 text-small uppercase">Domyślny</span>
            ) : undefined
          }
        >
          {view.model.state === "ok" ? <ModelForm model={view.model} /> : <Unavailable />}
        </Card>
        <Card title={POOL_TITLE} id="pool" kicker="04">
          {view.pool.state === "ok" ? <PoolForm pool={view.pool} /> : <Unavailable />}
        </Card>
        {[videoPrompt!, postPrompt!].map((p, i) => (
          <Card
            key={p.kind}
            title={p.kind === "summarise" ? "Prompt streszczania filmów" : "Prompt streszczania wpisów"}
            id={`prompt-${p.kind}`}
            kicker={`0${5 + i}`}
            aside={
              p.state === "ok" && p.activeId === "default" ? (
                <span className="rounded-sm border px-2 py-0.5 text-small uppercase">Wbudowany</span>
              ) : undefined
            }
          >
            {p.state === "ok" ? <PromptEditor view={p} /> : <Unavailable />}
          </Card>
        ))}
        <Card
          title={SUBSCRIBERS_TITLE}
          id="subscribers"
          kicker="07"
          focusableHeading
          aside={
            view.subscribers.state === "ok" ? (
              <span className="text-small">limit {view.subscribers.limit}</span>
            ) : undefined
          }
        >
          {view.subscribers.state === "ok" ? <SubscribersSection view={view.subscribers} /> : <Unavailable />}
        </Card>
      </div>
    </div>
  );
}
