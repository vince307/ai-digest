// DESIGN-GAP: the 0-watch line is ours; the package only shows a non-empty block.
export const WATCH_EMPTY = "Na razie nic nie ma werdyktu „Warto obejrzeć”.";

/** Polish plural of the watch block headline. */
export function watchHeadline(n: number): string {
  if (n === 1) return "1 materiał wart Twojej uwagi.";
  const last = n % 10;
  const teen = n % 100 >= 12 && n % 100 <= 14;
  if (last >= 2 && last <= 4 && !teen) return `${n} materiały warte Twojej uwagi.`;
  return `${n} materiałów wartych Twojej uwagi.`;
}
