import { listGuestsView } from "../../core/guests/operations";
import type { GuestRow, GuestStatus } from "../../core/db/guests";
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

/** The guests for the page: an absent store is an empty list, a faulty one „unavailable”; never throws. */
export function guestsProps(env: Record<string, string | undefined>, now: Date = new Date()): GuestsProps {
  const view = listGuestsView(env, now);
  if (view.state === "busy") return { state: "busy" };
  if (view.state === "unavailable") return { state: "unavailable" };
  return { state: "ok", rows: view.guests.map(toRowProps) };
}
