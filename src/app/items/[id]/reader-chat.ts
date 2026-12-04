import type { Role } from "../../session";

/**
 * The chat pane of the item page. The owner gets the live pane; a demo visitor gets the static example (D7: visible but
 * inactive, content that never comes from `chat.db`), so the builder that reads the owner's threads never runs for them;
 * a guest gets none.
 */
export function chatForRole<T>(role: Role, build: () => T, example?: () => T): T | null {
  if (role === "owner") return build();
  if (role === "demo" && example) return example();
  return null;
}
