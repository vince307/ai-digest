/** What a guest form shows after an action: fixed words only, never an address. */
export type GuestFormState = {
  tone: "ok" | "warning" | "error";
  code:
    | "invited"
    | "reinvited"
    | "disabled"
    | "enabled"
    | "removed"
    | "contact_removed"
    | "contact_not_found"
    | "invalid"
    | "owner"
    | "exists"
    | "cap"
    | "config"
    | "not_found"
    | "state"
    | "send_failed"
    | "busy"
    | "failed"
    | "stale";
} | null;
