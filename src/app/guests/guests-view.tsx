import { EngineState } from "@/components/reading-desk/engine-state";
import { Card, EmptyState } from "@/components/reading-desk/primitives";
import { TagChip } from "@/components/ui/tag-chip";
import { DemoContacts } from "./demo-contacts";
import { GuestActions } from "./guest-actions";
import type { ContactsProps, GuestRowProps, GuestsProps } from "./guests-props";
import { InviteForm } from "./invite-form";

const TONE: Record<GuestRowProps["status"], string> = {
  invited: "text-text-muted",
  active: "text-success",
  expired: "text-warning",
  disabled: "text-text-muted",
};

function GuestRowView({ guest, readOnly }: { guest: GuestRowProps; readOnly: boolean }) {
  return (
    <li className="px-5 py-4 max-wide:px-3.5">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-body font-medium wrap-anywhere">
            {guest.address}
            {guest.example && (
              <>
                {" "}
                <TagChip>przykład</TagChip>
              </>
            )}
          </p>
          <p className="text-small text-text-muted">
            <span className={TONE[guest.status]}>{guest.word}</span>
            {guest.activated && <> · {guest.activated}</>}
            {guest.lastLogin && <> · {guest.lastLogin}</>}
          </p>
        </div>
        <GuestActions id={guest.id} label={guest.address} actions={guest.actions} readOnly={readOnly} />
      </div>
      {guest.logins.length > 0 && (
        <details className="mt-2 text-small">
          <summary className="cursor-pointer text-text-muted">Historia logowań</summary>
          <ul className="mt-1 space-y-0.5 text-text-muted">
            {guest.logins.map((at, i) => (
              <li key={`${i}-${at}`}>{at}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

/** The guests body over already-read props; the page reads, this renders (so a test can pin every state). */
export function GuestsView({
  list,
  contacts = null,
  readOnly = false,
}: {
  list: GuestsProps;
  /** The owner's demo contacts; null for a demo visitor (never read for one). */
  contacts?: ContactsProps | null;
  readOnly?: boolean;
}) {
  if (list.state !== "ok")
    return (
      <Card>
        <EngineState kind="unavailable" />
      </Card>
    );
  return (
    <>
      <div className="grid items-start gap-6 wide:grid-cols-sources">
        <Card title="Goście" id="guests" aside="Dostęp do materiałów" focusableHeading>
          {list.rows.length === 0 ? (
            <EmptyState title="Nie zaprosiłeś jeszcze nikogo." description="Zaproś pierwszą osobę w formularzu." />
          ) : (
            <ul className="-mx-5 -mt-4 -mb-5 divide-y">
              {list.rows.map((g) => (
                <GuestRowView key={g.id} guest={g} readOnly={readOnly} />
              ))}
            </ul>
          )}
        </Card>
        <Card title="Zaproś gościa" id="invite-guest" kicker="Dostęp tylko do czytania">
          <InviteForm readOnly={readOnly} />
        </Card>
      </div>
      {contacts !== null && <DemoContacts contacts={contacts} />}
    </>
  );
}
