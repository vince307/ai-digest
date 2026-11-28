import { parseRecipients } from "../mail/recipients";

const ADDRESS_MAX = 254;

/** The one guest-address normaliser (invite and login by address): one address, trimmed, lowercased, no CR/LF/NUL, at most 254 characters; null otherwise. */
export function normaliseGuestAddress(input: unknown): string | null {
  const parsed = parseRecipients(typeof input === "string" ? input : "");
  if (!parsed.ok || parsed.list.length !== 1) return null;
  const address = parsed.list[0]!;
  return address.length <= ADDRESS_MAX ? address : null;
}
