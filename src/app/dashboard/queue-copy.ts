import { plPlural } from "@/lib/usage-format";

/**
 * The words after the count of stored summaries the digest cannot read (OB-225); null at 0, so nothing is shown.
 * DESIGN-GAP: the kit has no wording for it; „<n> streszczeń nie da się odczytać” is this change's proposal (change.md).
 */
export function invalidWords(n: number): string | null {
  if (n <= 0) return null;
  return plPlural(n, "streszczenie", "streszczenia", "streszczeń") + " nie da się odczytać";
}
