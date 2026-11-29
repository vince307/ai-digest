import type { Role } from "../../session";

/** The chat pane of the item page: owner only; a guest gets none and the builder (it reads owner threads) never runs. */
export function chatForRole<T>(role: Role, build: () => T): T | null {
  return role === "owner" ? build() : null;
}
