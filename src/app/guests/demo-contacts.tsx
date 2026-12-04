import { EngineState } from "@/components/reading-desk/engine-state";
import { Card, EmptyState } from "@/components/reading-desk/primitives";
import type { ContactsProps } from "./guests-props";
import { RemoveDemoContact } from "./remove-demo-contact";

// DESIGN-GAP 11 (demo-account): the kit has no contacts view; the heading „Kontakty demo”, the rows (address, first entry,
// number of entries) and the removal follow the guests list (pending the owner's accept-or-replace). Owner only: the
// page passes `contacts` for the owner alone, a demo visitor's props never carry it.
export function DemoContacts({ contacts }: { contacts: ContactsProps }) {
  return (
    <div className="mt-6">
      <Card title="Kontakty demo" id="demo-contacts" aside="Osoby, które weszły do demo" focusableHeading>
        {contacts.state !== "ok" ? (
          <EngineState kind="unavailable" />
        ) : contacts.rows.length === 0 ? (
          <EmptyState
            title="Nikt jeszcze nie wszedł do demo."
            description="Wpisy pojawią się tu po pierwszym wejściu przez link."
          />
        ) : (
          <ul className="-mx-5 -mt-4 -mb-5 divide-y">
            {contacts.rows.map((c) => (
              <li key={c.address} className="px-5 py-4 max-wide:px-3.5">
                <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <div className="min-w-0">
                    <p className="text-body font-medium wrap-anywhere">{c.address}</p>
                    <p className="text-small text-text-muted">
                      {c.firstEntry} · wejść: {c.entries}
                    </p>
                  </div>
                  <RemoveDemoContact address={c.address} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
