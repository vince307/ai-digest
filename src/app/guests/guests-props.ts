import { listDemoContacts } from "../../core/demo/operations";
import { listGuestsView } from "../../core/guests/operations";
import type { GuestRow, GuestStatus } from "../../core/db/guests";
import { portalLog, type LogDeps } from "../../core/portal/log";
import type { Role } from "../../core/portal/roles";
import { formatWarsaw } from "../../core/status/format";

export type GuestAction = "reinvite" | "disable" | "enable";

export interface GuestRowProps {
  id: number;
  address: string;
  status: GuestStatus;
  /** The status as the list says it. */
  word: string;
  /** „aktywny od …” or null. */
  activated: string | null;
  /** „ostatnie logowanie …” or null. */
  lastLogin: string | null;
  logins: string[];
  actions: GuestAction[];
  /** A fixed example row of the demo view (D11), marked „przykład”; never a real guest. */
  example?: boolean;
}

export type GuestsProps = { state: "ok"; rows: GuestRowProps[] } | { state: "unavailable" | "busy" };

// DESIGN-GAP 2 (guest-access): the status words are the plan's proposal.
export const STATUS_WORD: Record<GuestStatus, string> = {
  invited: "zaproszony",
  active: "aktywny",
  expired: "wygasło",
  disabled: "wyłączony",
};

const ACTIONS: Record<GuestStatus, GuestAction[]> = {
  invited: ["reinvite", "disable"],
  expired: ["reinvite", "disable"],
  active: ["disable"],
  disabled: ["enable"],
};

export function toRowProps(g: GuestRow): GuestRowProps {
  return {
    id: g.id,
    address: g.address,
    status: g.status,
    word: STATUS_WORD[g.status],
    activated: g.activatedAt ? `aktywny od ${formatWarsaw(g.activatedAt)}` : null,
    lastLogin: g.lastLoginAt ? `ostatnie logowanie ${formatWarsaw(g.lastLoginAt)}` : null,
    logins: g.logins.map((at) => formatWarsaw(at)),
    actions: ACTIONS[g.status],
  };
}

// DESIGN-GAP 6 (demo-account, D11): the demo view shows two fixed example rows (one active, one invited), never a real guest.
export const DEMO_GUEST_ROWS: readonly GuestRowProps[] = [
  {
    id: 1,
    address: "gosc@przyklad.pl",
    status: "active",
    word: STATUS_WORD.active,
    activated: "aktywny od 3 gru, 09:12",
    lastLogin: "ostatnie logowanie 4 gru, 08:40",
    logins: [],
    actions: ACTIONS.active,
    example: true,
  },
  {
    id: 2,
    address: "nowy-gosc@przyklad.pl",
    status: "invited",
    word: STATUS_WORD.invited,
    activated: null,
    lastLogin: null,
    logins: [],
    actions: ACTIONS.invited,
    example: true,
  },
];

/**
 * The guests for the page: an absent store is an empty list, a faulty one „unavailable”; never throws. For a demo
 * visitor the store is never opened: the fixed example rows are the whole answer (the real addresses cannot reach the props).
 */
export function guestsProps(
  env: Record<string, string | undefined>,
  now: Date = new Date(),
  role: Role = "owner",
): GuestsProps {
  if (role === "demo") return { state: "ok", rows: DEMO_GUEST_ROWS.map((r) => ({ ...r })) };
  const view = listGuestsView(env, now);
  if (view.state === "busy") return { state: "busy" };
  if (view.state === "unavailable") return { state: "unavailable" };
  return { state: "ok", rows: view.guests.map(toRowProps) };
}

export interface DemoContactRowProps {
  address: string;
  /** „pierwsze wejście …” */
  firstEntry: string;
  entries: number;
}

export type ContactsProps = { state: "ok"; rows: DemoContactRowProps[] } | { state: "unavailable" | "busy" };

/**
 * The owner's „Kontakty demo” (FR-033): contacts that entered at least once, newest entry first. An absent store is an
 * empty list, a faulty one „niedostępne”. For anyone but the owner it is null and the store is never opened: a demo
 * visitor's props carry no contact (the address of one visitor must never reach another).
 */
export function contactsProps(
  env: Record<string, string | undefined>,
  role: Role = "owner",
  log?: LogDeps,
): ContactsProps | null {
  if (role !== "owner") return null;
  const view = listDemoContacts(env);
  // OB-436: a busy or faulty store leaves one fixed-word journal line, never an address.
  if (view.state === "busy" || view.state === "unavailable") {
    portalLog(`demo_db=${view.state}`, {}, log);
    return { state: view.state };
  }
  return {
    state: "ok",
    rows: view.contacts.map((c) => ({
      address: c.address,
      firstEntry: c.firstEntryAt ? `pierwsze wejście ${formatWarsaw(c.firstEntryAt)}` : "",
      entries: c.entries,
    })),
  };
}
