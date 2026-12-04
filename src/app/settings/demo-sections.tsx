import { Card, EmptyState, FilterSelect } from "@/components/reading-desk/primitives";
import { ReadOnlyNote } from "@/components/reading-desk/read-only-note";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TagChip } from "@/components/ui/tag-chip";
import { groupDigits } from "@/lib/group-digits";
import {
  POOL_TITLE,
  RECIPIENTS_HINT,
  RECIPIENTS_INTRO,
  RECIPIENTS_TITLE,
  SUBSCRIBERS_TITLE,
  UNAVAILABLE_TEXT,
} from "./copy";
import { FiltersForm } from "./filters-form";
import { ModelForm } from "./model-form";
import { PoolForm } from "./pool-form";
import { SettingsLayout } from "./settings-layout";
import { SubscribersSection } from "./subscribers-section";
import type { DemoPromptView, DemoRecipientsView, DemoSettingsPageView } from "./types";

// DESIGN-GAP 5 (demo-account): the per-kind description of a prompt in the demo view and the line „dostępne we własnej
// instancji” (FR-031) are the plan's proposal; the prompt text itself never reaches this page.
const PROMPT_DESCRIPTION: Record<DemoPromptView["kind"], string> = {
  summarise:
    "Prompt określa, jak model streszcza film: werdykt „warto obejrzeć / przejrzeć / pominąć”, TL;DR, nowości i fragmenty, w języku polskim.",
  "summarise-post":
    "Prompt określa, jak model streszcza wpis na blogu: werdykt „warto przeczytać / przejrzeć / pominąć”, TL;DR i najważniejsze punkty, w języku polskim.",
};
export const PROMPT_OWN_INSTANCE = "Treść promptu i jego edycja są dostępne we własnej instancji.";

function Unavailable() {
  return <EmptyState title="Niedostępne" description={UNAVAILABLE_TEXT} />;
}

/** The recipients card of the demo view: two example addresses marked „przykład”, a disabled field and disabled buttons. */
export function DemoRecipients({ view }: { view: DemoRecipientsView }) {
  return (
    <div className="space-y-4">
      <p className="text-small text-text-muted">{RECIPIENTS_INTRO}</p>
      <div className="space-y-1">
        <label htmlFor="recipients-field" className="text-small font-semibold">
          Odbiorcy
        </label>
        <Input
          id="recipients-field"
          type="text"
          autoComplete="off"
          disabled
          readOnly
          value={view.examples.join(", ")}
          className="min-h-11"
          aria-describedby="recipients-hint"
        />
        <p id="recipients-hint" className="text-small text-text-muted">
          {RECIPIENTS_HINT} Najwyżej {view.max}.
        </p>
      </div>
      <ul className="flex flex-wrap items-center gap-2" aria-label="Przykładowe adresy">
        {view.examples.map((a) => (
          <li key={a} className="flex items-center gap-2 text-small">
            <span>{a}</span>
            <TagChip>przykład</TagChip>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3 max-narrow:*:w-full">
        <Button type="button" variant="outline" disabled className="min-h-11">
          Zapisz adresy
        </Button>
        <Button type="button" variant="secondary" disabled className="min-h-11">
          Wyślij mail testowy
        </Button>
      </div>
      <ReadOnlyNote />
    </div>
  );
}

/** One prompt of the demo view: description, model, versions and the newest save date; the text and the editor are absent. */
export function DemoPrompt({ view }: { view: DemoPromptView }) {
  return (
    <div className="space-y-4">
      <p className="text-small text-text-muted">{PROMPT_DESCRIPTION[view.kind]}</p>
      <dl className="grid gap-3 narrow:grid-cols-3">
        <div>
          <dt className="text-small text-text-muted">Model</dt>
          <dd className="font-mono text-small">{view.model}</dd>
        </div>
        <div>
          <dt className="text-small text-text-muted">Wersje promptu</dt>
          <dd className="text-small">
            {view.versionCount === 0 ? "wbudowany prompt" : `${view.versionCount}, ostatnia ${view.lastSavedAt ?? "—"}`}
          </dd>
        </div>
        <div>
          <dt className="text-small text-text-muted">Limit treści</dt>
          <dd className="text-small">{groupDigits(view.maxChars)} znaków</dd>
        </div>
      </dl>
      <p className="text-small font-semibold">{PROMPT_OWN_INSTANCE}</p>
      <section className="space-y-3 rounded-md bg-surface-raised p-5" aria-label="Sprawdź na materiale">
        <h3 className="font-display text-h2">Sprawdź na materiale</h3>
        <FilterSelect label="Materiał do podglądu" id={`demo-preview-${view.kind}`} disabled>
          <option>—</option>
        </FilterSelect>
        <Button type="button" disabled className="min-h-11">
          Podgląd
        </Button>
        <ReadOnlyNote />
      </section>
    </div>
  );
}

/** The settings cards for a demo visitor over the redacted view; every control is disabled and no Server Action is bound. */
export function DemoSettingsSections({ view }: { view: DemoSettingsPageView }) {
  const [videoPrompt, postPrompt] = view.prompts;
  return (
    <SettingsLayout>
      <Card title={RECIPIENTS_TITLE} id="recipients" kicker="01">
        <DemoRecipients view={view.recipients} />
      </Card>
      <Card title="Filtry materiałów" id="filters" kicker="02">
        {view.filters.state === "ok" ? <FiltersForm filters={view.filters} readOnly /> : <Unavailable />}
      </Card>
      <Card title="Model streszczeń" id="model" kicker="03">
        {view.model.state === "ok" ? <ModelForm model={view.model} readOnly /> : <Unavailable />}
      </Card>
      <Card title={POOL_TITLE} id="pool" kicker="04">
        {view.pool.state === "ok" ? <PoolForm pool={view.pool} readOnly /> : <Unavailable />}
      </Card>
      {[videoPrompt!, postPrompt!].map((p, i) => (
        <Card
          key={p.kind}
          title={p.kind === "summarise" ? "Prompt streszczania filmów" : "Prompt streszczania wpisów"}
          id={`prompt-${p.kind}`}
          kicker={`0${5 + i}`}
        >
          <DemoPrompt view={p} />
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
        {view.subscribers.state === "ok" ? <SubscribersSection view={view.subscribers} readOnly /> : <Unavailable />}
      </Card>
    </SettingsLayout>
  );
}
