import { EmptyState, Card } from "@/components/reading-desk/primitives";
import { UNAVAILABLE_TEXT, POOL_TITLE, RECIPIENTS_TITLE, SUBSCRIBERS_TITLE } from "./copy";
import { SettingsLayout } from "./settings-layout";
import { SubscribersSection } from "./subscribers-section";
import { FiltersForm } from "./filters-form";
import { ModelForm } from "./model-form";
import { PoolForm } from "./pool-form";
import { RecipientsForm } from "./recipients-form";
import { PromptEditor } from "./prompt-editor";
import type { SettingsPageView } from "./types";

function Unavailable() {
  return <EmptyState title="Niedostępne" description={UNAVAILABLE_TEXT} />;
}

/** The section index and cards over an already-read view; the page reads, this renders (so a test can pin the degraded states). */
export function SettingsSections({ view }: { view: SettingsPageView }) {
  const [videoPrompt, postPrompt] = view.prompts;
  return (
    <SettingsLayout>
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
    </SettingsLayout>
  );
}
