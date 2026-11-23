// What „Usuń” shows after the caller's confirm function ran. Client-safe. The caller returns null (done) or its own
// fixed sentence; a throw never shows its message: a skew shows the refresh prompt, anything else the fixed line.
import { callGuarded } from "./guard-action";

// DESIGN-GAP: the kit's own line „Nie udało się usunąć. Spróbuj ponownie.” stays the transport sentence.
export const CONFIRM_FAILED = "Nie udało się usunąć. Spróbuj ponownie.";

export type ConfirmOutcome = { done: true } | { done: false; skew: boolean; message: string };

export async function runConfirm(onConfirm: () => Promise<string | null>): Promise<ConfirmOutcome> {
  const res = await callGuarded(onConfirm);
  if (!res.ok) return { done: false, skew: res.kind === "skew", message: CONFIRM_FAILED };
  return res.value === null ? { done: true } : { done: false, skew: false, message: res.value };
}
